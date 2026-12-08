# v1 demo script: what changed for the person using it

Six clicks, about five minutes, on the local v1 (app on VAMS Rust). Use a copy of a
preset, not one of Itamar's own: step 5 makes the copy, step 6 removes it.

| # | Click | What to point out | What it did before (live site) |
|---|---|---|---|
| 1 | **Presets** tab, then a preset | It opens with its circle chart. Every painting was analysed with one fixed recipe, so the same painting always gives the same chart | Each analysis started from a random point; the same painting could give a slightly different chart each time |
| 2 | **Save as New**, type a name, **Save Preset** | The button says it is busy; a message "Preset "…" created and loaded" stays under the header; the new copy is now the loaded preset, so the next save goes to the copy | No busy state, the progress stuck at 0, the message showed far below the screen, and the next save still went to the old preset |
| 3 | **Delete** on one painting of the copy | An "Unsaved changes" mark appears next to the preset name | Nothing showed that the screen differed from what was saved |
| 4 | Click another preset in the list | The app asks before it throws the change away (closing the tab asks too). Choose Cancel | The change was lost without a word |
| 5 | **Save Changes** | Busy while saving, then "Preset saved"; the paintings stay where they are (no card or chart is redrawn) and the mark goes away | Buttons did not wait for the save; a failed upload still wrote the preset without that painting |
| 6 | **Delete Preset**, then **Delete** | "Preset deleted", and the copy is gone from the list | Same, but the message could be off screen |

Two things to mention without clicking:

- A new browser starts on the 32 human colour names (Human 32 v1), the same set the paintings were analysed with, and "Reset to Default" goes back to it. Before, it started on the old CSS web colours.
- A save is all or nothing, and if VAMS has no room left for this minute the app says so before it writes, instead of leaving half a preset.

Built in commits `021cb69` to `8e2c920` (4 December), `6a5ce67` (request limit) and `5cb0547` (defaults) on the branch `claude/image-colors-ui-1d1b05`.
