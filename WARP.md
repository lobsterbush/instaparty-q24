# InstaParty q24 dashboard

**Status:** Active

Passphrase-gated GitHub Pages dashboard presenting the coded open-ended
responses from the InstaParty four-country survey, with all content encrypted
at rest and decrypted in the browser.

**Authors:** Charles Crabtree, Associate Professor, School of Social Sciences,
Monash University and Professor, University College, Korea University. The
InstaParty survey is a collaborative project; the full author list is still to
be added.

## Notes for future sessions

- This repository is a build output, not a source of truth. Everything is
  generated from the private InstaParty repository by
  `analysis/text/09_build_site.py`.
- `bundle.json` is ciphertext. Never commit a plaintext copy of the tables or
  the content here, and never commit the passphrase.
- The passphrase lives in `analysis/text/site/PASSPHRASE.txt` in the private
  repository, which is gitignored. It is not recoverable: if it is lost, rebuild
  the bundle with a new one.
- The findings are unpublished. Treat anything decrypted from this site as
  confidential to the project.
