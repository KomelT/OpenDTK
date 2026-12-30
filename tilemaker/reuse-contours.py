#!/usr/bin/env python3
"""Copy the serialized MVT ``contour`` layer from one MBTiles archive to another."""

import argparse
import gzip
import json
import shutil
import sqlite3
import sys
from pathlib import Path


def _varint(data, pos):
    value = shift = 0
    while pos < len(data) and shift < 70:
        byte = data[pos]
        pos += 1
        value |= (byte & 0x7F) << shift
        if byte < 0x80:
            return value, pos
        shift += 7
    raise ValueError("invalid/truncated protobuf varint")


def _layer_name(layer):
    pos = 0
    while pos < len(layer):
        key, pos = _varint(layer, pos)
        field, wire = key >> 3, key & 7
        if wire == 0:
            _, pos = _varint(layer, pos)
        elif wire == 1:
            pos += 8
        elif wire == 2:
            size, start = _varint(layer, pos)
            end = start + size
            if end > len(layer):
                raise ValueError("truncated MVT layer")
            if field == 1:
                return layer[start:end].decode("utf-8")
            pos = end
        elif wire == 5:
            pos += 4
        else:
            raise ValueError(f"unsupported protobuf wire type {wire}")
        if pos > len(layer):
            raise ValueError("truncated MVT layer")
    return None


def _split_tile(raw):
    """Return exact top-level field byte slices, with layer names where applicable."""
    data = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
    fields = []
    pos = 0
    while pos < len(data):
        start = pos
        key, pos = _varint(data, pos)
        field, wire = key >> 3, key & 7
        name = None
        if wire == 0:
            _, pos = _varint(data, pos)
        elif wire == 1:
            pos += 8
        elif wire == 2:
            size, body = _varint(data, pos)
            end = body + size
            if end > len(data):
                raise ValueError("truncated MVT tile")
            if field == 3:
                name = _layer_name(data[body:end])
            pos = end
        elif wire == 5:
            pos += 4
        else:
            raise ValueError(f"unsupported protobuf wire type {wire}")
        if pos > len(data):
            raise ValueError("truncated MVT tile")
        fields.append((name if field == 3 else None, data[start:pos]))
    return fields, raw[:2] == b"\x1f\x8b"


def _merge_tile(fresh, source_contour, gzip_output=None):
    fields, was_gzip = _split_tile(fresh)
    kept = [raw for name, raw in fields if name != "contour"]
    # Put the original field at the position of a replaced contour layer, or append.
    if source_contour is not None:
        positions = [i for i, (name, _) in enumerate(fields) if name == "contour"]
        if positions:
            insert = sum(1 for name, _ in fields[:positions[0]] if name != "contour")
            kept.insert(insert, source_contour)
        else:
            kept.append(source_contour)
    merged = b"".join(kept)
    if gzip_output is None:
        gzip_output = was_gzip
    return gzip.compress(merged, mtime=0) if gzip_output else merged


def _contour_field(raw):
    fields, _ = _split_tile(raw)
    contours = [field for name, field in fields if name == "contour"]
    if len(contours) > 1:
        raise ValueError("tile contains multiple contour layers")
    return contours[0] if contours else None


def _vector_layers(db):
    row = db.execute("SELECT value FROM metadata WHERE name='json'").fetchone()
    if not row:
        return None
    try:
        return json.loads(row[0]).get("vector_layers", [])
    except (ValueError, AttributeError):
        return None


def _merge_metadata(source, target):
    source_layers = _vector_layers(source)
    if source_layers is None:
        return
    contour = next((layer for layer in source_layers if layer.get("id") == "contour"), None)
    if contour is None:
        return
    target_layers = _vector_layers(target) or []
    result = [layer for layer in target_layers if layer.get("id") != "contour"]
    result.append(contour)
    row = target.execute("SELECT value FROM metadata WHERE name='json'").fetchone()
    metadata = json.loads(row[0]) if row else {}
    metadata["vector_layers"] = result
    target.execute(
        "INSERT INTO metadata(name,value) VALUES('json',?) "
        "ON CONFLICT(name) DO UPDATE SET value=excluded.value",
        (json.dumps(metadata, separators=(",", ":"), ensure_ascii=False),),
    )


def graft(source_path, fresh_path, output_path):
    source_path, fresh_path, output_path = map(Path, (source_path, fresh_path, output_path))
    for path in (source_path, fresh_path):
        if not path.is_file():
            raise FileNotFoundError(path)
    if output_path.resolve() in (source_path.resolve(), fresh_path.resolve()):
        raise ValueError("output must not overwrite either input")
    if output_path.exists() or output_path.is_symlink():
        raise FileExistsError(f"output already exists: {output_path}")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive creation prevents overwriting an existing file, including in a race.
    created = False
    try:
        with fresh_path.open("rb") as source_file:
            target_file = output_path.open("xb")
            created = True
            with target_file:
                shutil.copyfileobj(source_file, target_file, length=1024 * 1024)
                target_file.flush()
    except Exception:
        # If exclusive create succeeded, this path is ours; never remove a file
        # that existed before this invocation.
        if created:
            output_path.unlink()
        raise
    src = dst = None
    try:
        src = sqlite3.connect(f"file:{source_path.resolve()}?mode=ro", uri=True)
        dst = sqlite3.connect(output_path)
        src.execute("PRAGMA query_only=ON")
        dst.execute("PRAGMA busy_timeout=30000")
        dst.execute("BEGIN")
        # Iterate destination tiles; source is looked up one tile at a time, keeping
        # memory bounded to individual tile payloads rather than the archive.
        # Match the fresh archive encoding for source-only contour tiles.
        sample = dst.execute("SELECT tile_data FROM tiles LIMIT 1").fetchone()
        gzip_output = bool(sample and sample[0][:2] == b"\x1f\x8b")
        cur = dst.execute("SELECT zoom_level,tile_column,tile_row,tile_data FROM tiles")
        updates = []
        for z, x, y, tile in cur:
            old = src.execute(
                "SELECT tile_data FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?",
                (z, x, y),
            ).fetchone()
            old_field = _contour_field(old[0]) if old else None
            merged = _merge_tile(tile, old_field, gzip_output)
            if merged != tile:
                updates.append((merged, z, x, y))
            if len(updates) >= 128:
                dst.executemany(
                    "UPDATE tiles SET tile_data=? WHERE zoom_level=? AND tile_column=? AND tile_row=?",
                    updates,
                )
                updates.clear()
        if updates:
            dst.executemany(
                "UPDATE tiles SET tile_data=? WHERE zoom_level=? AND tile_column=? AND tile_row=?",
                updates,
            )
        # Add tiles that only existed in the original contour archive.
        for z, x, y, tile in src.execute("SELECT zoom_level,tile_column,tile_row,tile_data FROM tiles"):
            if dst.execute(
                "SELECT 1 FROM tiles WHERE zoom_level=? AND tile_column=? AND tile_row=?",
                (z, x, y),
            ).fetchone():
                continue
            contour = _contour_field(tile)
            if contour is not None:
                dst.execute(
                    "INSERT INTO tiles VALUES(?,?,?,?)",
                    (z, x, y, _merge_tile(b"", contour, gzip_output)),
                )
        _merge_metadata(src, dst)
        dst.commit()
    except Exception:
        if dst is not None:
            dst.rollback()
            dst.close()
        if src is not None:
            src.close()
        output_path.unlink(missing_ok=True)
        raise
    dst.close()
    src.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ORIGINAL_MBtiles", help="MBTiles containing preserved contours")
    parser.add_argument("NEW_OSM_MBtiles", help="fresh OSM MBTiles (never modified)")
    parser.add_argument("OUTPUT_MBtiles", help="new staged MBTiles path; must not exist")
    args = parser.parse_args()
    try:
        graft(args.ORIGINAL_MBtiles, args.NEW_OSM_MBtiles, args.OUTPUT_MBtiles)
    except Exception as exc:
        print(f"reuse-contours: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
