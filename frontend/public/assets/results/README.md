# Real customer try-on result (homepage hero)

The hero shows a demonstration made with an AI-created model and dress, labelled as such. To replace it with a genuine
customer result:

1. Add three files here, with the same framing for the photo and the result (4:5, about 1080 px wide, under 300 KB):
   `femme-photo.jpg` (photo sent), `femme-piece.jpg` (garment), `femme-resultat.jpg` (result downloaded from LOOKIA).
2. Set `VITE_REAL_TRYON=1` in `frontend/.env`, then build.

Required: the **written consent** of the person shown for use on the website, and a try-on provider whose licence allows
commercial use (README §4.2). Write the date and the provider here:

| Person | Consent date | Provider |
|---|---|---|
| | | |
