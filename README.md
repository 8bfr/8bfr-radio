# 8BFR Radio

Clean independent music, playing 24/7, with DJ Vanessa.
Free to listen - no sign up, no account, no cost.
Live at https://8bfr.github.io/8bfr-radio/

## How it works

- The station runs on a shared clock (clock.js). Every listener's page
  works out what is playing from the time of day, so everybody hears the
  same song at the same second, like real radio.
- Songs play in a shuffled rotation that reshuffles every cycle
  (about 76 minutes). A DJ Vanessa station break plays after every
  5 songs.
- Scheduled songs: add an entry to SCHEDULE in playlist.js with a song
  slug and an Eastern time ("HH:MM"). While that window is live, the
  pinned song plays for everybody, then the rotation picks back up.
- Only clean songs, and only songs the artist agreed to have played.
  James's songs are his own (not PRO-registered). Other artists join
  through 8bfr.com: verified artist, clean original song, submitted
  with permission. Originals only - no covers.

## Adding a song

1. Put the radio-safe MP3 in audio/<slug>.mp3 (192k, loudnorm -14 LUFS)
   and its cover in covers/<slug>.jpg (640x640).
2. Add {slug, title, artist, dur} to TRACKS in playlist.js
   (dur = exact seconds from ffprobe).
3. Commit and push. GitHub Pages updates in about a minute.

Staging tools live in the workspace under radio_page/ (stage.py,
gen_playlist.py, test_clock.js).
