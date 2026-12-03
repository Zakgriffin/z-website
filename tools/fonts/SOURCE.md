`ChakraPetch-Regular.ttf`: https://github.com/google/fonts/raw/main/ofl/chakrapetch/ChakraPetch-Regular.ttf
(SIL Open Font License; downloaded 2026-12-01).
`JetBrainsMono[wght].ttf`: https://github.com/google/fonts/raw/main/ofl/jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf
(SIL Open Font License; downloaded 2026-12-03; variable, outlines taken at its default weight 400).
tools/build-glyphs.mjs reads letter outlines from these with opentype.js into src/assets/glyphs.json;
the site itself loads both fonts from Google Fonts.
