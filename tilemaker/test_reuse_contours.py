import gzip
import importlib.util
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path


MODULE = Path(__file__).with_name("reuse-contours.py")
spec = importlib.util.spec_from_file_location("reuse_contours", MODULE)
reuse = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reuse)


def varint(value):
    out = bytearray()
    while value > 127:
        out.append((value & 127) | 128)
        value >>= 7
    return bytes(out + bytes([value]))


def field(number, payload):
    return varint((number << 3) | 2) + varint(len(payload)) + payload


def layer(name, marker):
    # marker is an opaque field, so exact serialization can be checked.
    return field(1, name.encode()) + field(15, marker)


def tile(*layers):
    return gzip.compress(b"".join(field(3, item) for item in layers), mtime=0)


def layer_fields(blob):
    return [raw for name, raw in reuse._split_tile(blob)[0] if name is not None]


def make_db(path, tiles, contour_meta=True):
    db = sqlite3.connect(path)
    db.executescript(
        "CREATE TABLE tiles(zoom_level INTEGER,tile_column INTEGER,tile_row INTEGER,tile_data BLOB,"
        "PRIMARY KEY(zoom_level,tile_column,tile_row));"
        "CREATE TABLE metadata(name TEXT PRIMARY KEY,value TEXT);"
    )
    for (z, x, y), payload in tiles.items():
        db.execute("INSERT INTO tiles VALUES(?,?,?,?)", (z, x, y, payload))
    layers = [{"id": "roads", "fields": {}}]
    if contour_meta:
        layers.append({"id": "contour", "fields": {"z": "Number"}, "minzoom": 0})
    db.execute("INSERT INTO metadata VALUES('json',?)",
               (json.dumps({"vector_layers": layers}),))
    db.commit()
    db.close()


class ReuseContoursTest(unittest.TestCase):
    def test_exact_contour_preserves_fresh_other_layers_union_and_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            original, fresh, output = [Path(tmp) / name for name in ("old.mbtiles", "new.mbtiles", "out.mbtiles")]
            old_contour = field(3, layer("contour", b"\x99old"))
            old = {
                (1, 0, 0): tile(layer("contour", b"\x99old"), layer("water", b"old")),
                (1, 1, 0): tile(layer("contour", b"only-old")),
            }
            new_roads = layer("roads", b"fresh-road")
            old_gone = layer("contour", b"new-only-contour")
            make_db(original, old)
            make_db(fresh, {
                (1, 0, 0): tile(new_roads, old_gone),
                (1, 1, 1): tile(new_roads, old_gone),
            }, contour_meta=False)
            reuse.graft(original, fresh, output)
            db = sqlite3.connect(output)
            got = {(z, x, y): payload for z, x, y, payload in db.execute("SELECT * FROM tiles")}
            first = layer_fields(got[(1, 0, 0)])
            self.assertEqual(first, [field(3, layer("roads", b"fresh-road")), old_contour])
            self.assertEqual(layer_fields(got[(1, 1, 1)]),
                             [field(3, layer("roads", b"fresh-road"))])
            self.assertEqual(layer_fields(got[(1, 1, 0)]),
                             [field(3, layer("contour", b"only-old"))])
            meta = json.loads(db.execute("SELECT value FROM metadata WHERE name='json'").fetchone()[0])
            self.assertEqual([x["id"] for x in meta["vector_layers"]], ["roads", "contour"])
            self.assertEqual(meta["vector_layers"][-1]["fields"], {"z": "Number"})
            db.close()

    def test_uncompressed_tile_and_removing_current_contour(self):
        fresh = field(3, layer("roads", b"keep")) + field(3, layer("contour", b"remove"))
        merged = reuse._merge_tile(fresh, None)
        self.assertEqual(layer_fields(merged), [field(3, layer("roads", b"keep"))])

    def test_source_only_tile_uses_fresh_gzip_encoding(self):
        merged = reuse._merge_tile(b"", field(3, layer("contour", b"original")), True)
        self.assertEqual(merged[:2], b"\x1f\x8b")
        self.assertEqual(layer_fields(merged), [field(3, layer("contour", b"original"))])

    def test_existing_output_is_not_overwritten_or_removed(self):
        with tempfile.TemporaryDirectory() as tmp:
            original, fresh, output = [Path(tmp) / name for name in ("old", "new", "out")]
            make_db(original, {})
            make_db(fresh, {})
            output.write_bytes(b"keep me")
            with self.assertRaises(FileExistsError):
                reuse.graft(original, fresh, output)
            self.assertEqual(output.read_bytes(), b"keep me")


if __name__ == "__main__":
    unittest.main()
