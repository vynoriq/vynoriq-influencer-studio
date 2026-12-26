<p align="center"><img src="ui/app-icon.svg" width="96" alt=""></p>
<h1 align="center">Vynoriq Influencer Studio</h1>
<p align="center">Free AI influencer generator for Windows. Pick a person, a place and a move; the studio makes the photo and the vertical video.<br>Runs on your own NVIDIA card, or with your own Gemini key.</p>

![Copy any dance and other examples](docs/home.png)

![The studio](docs/create.png)

## What it does

- **Video:** an AI character dances, walks, shows an outfit or says hello for 5, 10 or 15 seconds, 1080 x 1920.
- **Photos:** the same face in 14 places and 10 outfits, or in a place and outfit you describe.
- **Copy a video:** your character follows the movement in a video you have the right to use. Take the outfit from pictures, a photo or the video itself. Two ready moves are included. Local engine only.
- **Two friends:** two characters in one video.
- **Characters:** six starter characters, or choose looks, hair, skin and body, draw new faces and keep the one you like.
- **Music:** instrumental tracks made on your PC, or your own song.
- **Outfits:** 10 ready outfits in 13 colours, or write your own.
- **AI label:** always in the picture and inside the file.

## Two ways to run it

| | This PC | My own key |
|---|---|---|
| Cost | Free | Google charges your key; video needs a paid key |
| Needs | NVIDIA card, 12 GB recommended | Internet |
| Private | Nothing leaves the PC | Photos and prompts go to Google |
| Setup | Download the packs inside the app | Paste the key |

| Pack | Model | Licence |
|---|---|---|
| Local engine | ComfyUI (separate program) | GPL-3.0 |
| AI photos and new faces | Z-Image Turbo | Apache-2.0 |
| Same face, new outfit | Qwen Image Edit 2511 | Apache-2.0 |
| Photo to video | Wan 2.2 | Apache-2.0 |
| Copy a video | Wan Animate 2 | Apache-2.0 |
| Sharp 1080p | SeedVR2 | Apache-2.0 |
| Music | ACE-Step 1.5 | MIT |

All packs together are about 103 GB. Each has its own Download button with pause, continue and a checksum.

![Model packs](docs/engine.png)

The example videos in the app are AI-made with the models in this table. Some were finished in an earlier build of the studio.

## Rules in the app

Invented adults only, 21 or older. No real people, no face swap, no nudity. Turn on the AI label of Instagram, TikTok, YouTube or Facebook when you post.

## Status

Version 0.1.0 is the first public version. What was and was not tested is written in the [release notes](https://github.com/vynoriq/vynoriq-influencer-studio/releases).

## Build it

```
npm install
npm run vendor
npm start
npm test
npm run dist
```

## Licence

MIT OR Apache-2.0, at your choice. See [NOTICE](NOTICE) and [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt). Not affiliated with Google or with the makers of the models.

Made by [Vynoriq](https://vynoriq.com/).
