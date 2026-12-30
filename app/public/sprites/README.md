`zelezniska_postaja.svg` and `zelezniska_postajalisce.svg` are the source
glyphs for the corresponding `dtk25` sprite entries.

`elektrifikacija.svg` is a purpose-drawn vector glyph based on the
electrified-railway mark on page 1 of `style/topografski-znaki-za-dtk25-vektor.pdf`,
visually checked against the original raster key. The arrow/zigzag silhouette
follows the raster key where the vector redraw is simplified. It contains no
rail baseline or ordinary track ticks. Its 12×20 transparent canvas attaches
at `(6,10)` and points upward.

`letalisce.svg` follows the wide transverse wing in the original key on page
2, which also appears in the Brnik and Lesce reference maps. The vector
redraw instead uses swept wings.

To repack these two marks with Inkscape and ImageMagick, crop the upper-left
block containing the cabin and station sprites, then composite both glyphs:

```sh
cd app/public/sprites
for icon in elektrifikacija letalisce; do
  inkscape --export-filename="${icon}-1x.png" "$icon.svg"
  inkscape --export-width=24 --export-filename="${icon}-2x.png" "$icon.svg"
done
magick dtk25.png -crop 42x21+0+0 +repage -background none -gravity northwest -extent 42x41 \
  elektrifikacija-1x.png -geometry +0+21 -composite \
  letalisce-1x.png -geometry +14+23 -composite dtk25.png
magick dtk25@2x.png -crop 84x42+0+0 +repage -background none -gravity northwest -extent 84x82 \
  elektrifikacija-2x.png -geometry +0+42 -composite \
  letalisce-2x.png -geometry +28+46 -composite dtk25@2x.png
rm elektrifikacija-{1,2}x.png letalisce-{1,2}x.png
```

The 1× JSON entries are `elektrifikacija (x=0,y=21,width=12,height=20)`
and `letalisce (x=14,y=23,width=12,height=12)`. Double these values for the
2× atlas. Preserve the existing cabin and station entries and pixels.

`trigonometricna_tocka.svg` je trikotnik z osrednjo piko po izvirnem ključu
DTK 25, str. 4. Znak je v prostem polju ob letališču: `14×14` pri `(27,24)`
v atlasu 1× oziroma `28×28` pri `(54,48)` v 2×. Pika je tudi prijemališče.

`kota.svg` je polna pika po ključu (str. 2). Uporablja se za proste kote in
vrhove; v atlasu je velikosti `8×8` pri `(2,13)` oziroma `16×16` pri `(4,26)`.
