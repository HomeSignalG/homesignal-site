# CLAUDE.md in small chunks (for readers that truncate long files)

Every file listed is a piece of `CLAUDE.md`, cut on line boundaries into chunks of at most 12,000 bytes of text, so a reader that cuts off long files still gets each one whole.
Nothing is summarized or dropped. Read the chunks **in the order listed**. Each chunk starts with one comment line (original line range, piece, chunk number) and ends with one comment line
`END chunk k of N`; if a chunk does not end with that line, it was cut off. `CLAUDE.md` is the source of truth; section headings are in `docs/claude-md-split/INDEX.md`.

Source when made: `CLAUDE.md` sha256 `1e713592b5c523ef582b3971f8477acd544f2567f17dca7bbd2cfb4af1b47ef4` (621766 bytes, 7171 lines). If CLAUDE.md changes later this set is out of date until regenerated.

There are 135 chunk files. The list of them is in 3 short lists, to be read in this order:

1. https://raw.githubusercontent.com/HomeSignalG/homesignal-site/main/docs/claude-md-chunks/INDEX-1-of-3.md
2. https://raw.githubusercontent.com/HomeSignalG/homesignal-site/main/docs/claude-md-chunks/INDEX-2-of-3.md
3. https://raw.githubusercontent.com/HomeSignalG/homesignal-site/main/docs/claude-md-chunks/INDEX-3-of-3.md

Check (drop each chunk's first and last line, join in name order, compare):

```bash
for f in docs/claude-md-chunks/[0-9]*.md; do sed '1d;$d' "$f"; done | sha256sum
sha256sum CLAUDE.md
```
