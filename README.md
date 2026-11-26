# InstaParty q24 dashboard

A passphrase-gated dashboard for the open-ended item in the InstaParty survey,
asking respondents in Great Britain, Italy, Poland and Romania what they think
of MPs who leave their parties.

Live at <https://lobsterbush.github.io/instaparty-q24/>.

## Authors

Analysis and dashboard: Charles Crabtree, Associate Professor, School of Social
Sciences, Monash University and Professor, University College, Korea University.

The InstaParty survey is a collaborative project. Add the full author list here
before circulating the repository.

## Overview

The findings are unpublished, so this repository holds no readable results. The
prose and all nine data tables are encrypted into `bundle.json`; the page
derives a key from a passphrase with PBKDF2-HMAC-SHA256 (600,000 iterations) and
decrypts the payload with AES-256-GCM in the browser. Without the passphrase the
repository is ciphertext.

What this does and does not protect:

- It does protect against anyone who finds the URL or the repository reading the
  findings. There is no plaintext copy to read, in the page source or anywhere
  else.
- It does not protect against someone who has the passphrase and shares it, and
  it cannot revoke access after the fact. Rebuilding with a new passphrase is the
  only revocation.
- It does not rate-limit guessing. The ciphertext is public, so an attacker can
  try passphrases offline at whatever speed their hardware allows. This is why
  the passphrase is machine-generated at 80 bits and the derivation is slow,
  rather than being something memorable.

GitHub Pages serves static files with no server, so no stronger guarantee is
available from this hosting. If the results need real access control, they
belong somewhere that can authenticate people.

## Contents

| File | What it is |
| --- | --- |
| `index.html` | Page shell and the unlock form. Carries no findings. |
| `style.css` | Styles, including both light and dark themes. |
| `app.js` | Unlock, decryption and every chart, drawn with d3 v7. |
| `bundle.json` | The encrypted payload: all prose and all nine tables. |

## Requirements

A current browser. `crypto.subtle` needs a secure context, so the page works
over https or on `localhost`, not from a `file://` path.

To view it locally:

```
python3 -m http.server 8765
```

then open <http://localhost:8765/>.

## Rebuilding

This repository is a build output. The analysis lives in the private InstaParty
repository, which holds the survey data, the coding pipeline and the scripts
that produce the figures:

1. `analysis/text/08_dashboard_data.R` writes the nine aggregate tables.
2. `analysis/text/09_build_site.py` encrypts those tables together with
   `analysis/text/site/content.html` and writes `docs/bundle.json`.
3. Copy `docs/` here and push.

Run step 2 with no arguments to generate a new passphrase, or pass
`--passphrase` to keep the current one. Changing the passphrase requires
rebuilding the bundle; there is no way to change it in place.

## Data

The encrypted tables hold aggregate statistics only: shares, effect estimates,
confidence intervals and agreement statistics. No respondent text and no case
identifiers are included here or anywhere in this repository. The written
answers stay on the research machine.
