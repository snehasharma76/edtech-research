# Sync across devices

The tracker can save your progress to a file in a GitHub repo, so your phone and laptop show the same log. It uses the GitHub API from your browser. There is no server and no extra account.

## How it works

- Progress is saved on each device first, so the tracker works offline.
- When you log pages, the tracker merges your progress with the file on GitHub and saves the result back.
- The file is `progress.json` on a branch named `progress`. Your main branch stays clean and your Pages site does not rebuild on every log.
- If you log pages on two devices before they sync, both sets of entries are kept. An entry you undo stays undone.

## Set it up

You do this once per device.

1. Push this repo to GitHub (see the README).
2. On GitHub, open Settings, then Developer settings, then Personal access tokens, then Fine-grained tokens, and choose Generate new token. You can also open https://github.com/settings/personal-access-tokens/new directly.
3. Name it, for example `reading tracker`. Set an expiry date, such as one year.
4. Under Repository access, choose Only select repositories, and pick this repo.
5. Under Repository permissions, set **Contents** to **Read and write**. Leave everything else as it is.
6. Generate the token and copy it. GitHub shows it only once.
7. Open the tracker, expand **Sync across devices**, and fill in:
   - Repo: `YOUR_GITHUB_USERNAME/edtech-research`
   - Branch for progress: `progress` (the tracker creates it the first time)
   - File: `progress.json`
   - Token: the one you copied
8. Click **Connect and sync**. The header shows when it last synced.

On your second device, open the same page and repeat step 7. Your progress appears after the first sync.

## Keep progress private

A public repo makes `progress.json` public. It contains page counts and dates, nothing else. If you would rather keep it private:

1. Create a second, private repo, for example `reading-progress`.
2. Make the token for that repo instead, with Contents set to Read and write.
3. Enter that repo name in the **Repo** box.

## Safety notes

- The token is stored in your browser's local storage on that device. It is never written to the repo.
- Use a fine-grained token for one repo only, with an expiry date. If a device is lost, delete the token in GitHub settings.
- **Disconnect** removes the token from the browser. Your progress stays on the device.

## If something goes wrong

| Message | What to do |
| --- | --- |
| GitHub rejected the token | The token expired or was copied wrongly. Make a new one. |
| The token is not allowed to do that | The token needs Contents set to Read and write on this repo. |
| GitHub could not find that repo or branch | Check the owner and repo name, and that the token covers this repo. |
| Another device saved at the same moment | Wait a few seconds and click Sync now. |
