**English** | [Español](../es/README.md)

# PaperLoop user guide

This guide describes the app as of Phase 06. Everything is stored in your browser on this device. Nothing is sent to a server or synced to other devices.

## Inventory workspaces

1. Open **Workspaces** and create a workspace, or add the example with 10 boxes.
2. In **Inventory**, add items. Stock changes need a reason, and each change creates a new revision you can inspect in **History**.
3. Archived workspaces are read-only. Only archived workspaces can be deleted, and deletion cannot be undone.

## Physical documents (branches)

A document is a copy of part of the inventory, taken from one revision. People work on the paper; you scan or type in what comes back.

1. In **Documents**, choose **New document**, select the items (up to 8 fit on one printable page), and choose the document language. The document keeps the values of that revision, even if the inventory changes later.
2. Open the document and choose **Download PDF**. Print it at actual size (100 %) on A4 paper; black and white is enough. Each printed copy has its own QR code, so two documents from the same revision are never confused.
3. On paper, people fill **one circle per row** with a dark pen. Rows are hundreds, tens, and units: for 7, fill only the 7 in the units row; for 25, fill 2 in the tens row and 5 in the units row. A field left empty means no change. Do not cover the black corner squares or the QR code.

## Scan a returned document

1. Open **Scanner** (on a phone: **More → Scanner**, or **Scan returned document** on any document). Choose **Take photo** to use the camera, or **Choose image** for a photo you already have.
2. PaperLoop finds the QR code and the four corner squares, corrects the perspective, and reads the circles. Everything happens on this device; the photo is not stored or sent anywhere. Only its SHA-256 fingerprint is kept, so you can match a photo you saved yourself.
3. Check the screen: the photo shows the page outline and the marks it found, each value says whether it was **Read**, **Empty**, or **Unclear**, and the image quality is **Good**, **Check the values**, or **Poor**. Compare every value with the paper. Unclear fields (two marks in a row, a faint mark) are left empty: type the number from the paper, or 0 for no change. Corrections are recorded.
4. Choose **Submit scan**. Nothing changes in the inventory until a review is confirmed.
5. Scanning the same page again, or scanning a page that was already typed in, changes nothing. If a new photo reads different values, it is refused: check the paper, or issue a new document.

Without a printer or a camera, open the document and choose **Transcribe returned document**: type only what is written. Pages with more than 8 items can only be transcribed.

## Review and conflicts

1. **Conflicts** shows the review batch: the documents waiting to be merged, compared with their base revision and with the current inventory.
2. If several documents ask for more stock than there is, or one asks for more than is left now, PaperLoop shows the shortage and waits for your decision. Allocate an amount to each request (never more than requested, and never more than available in total) or reject requests with a reason. Stock received on documents in the same batch is not counted until it is merged.
3. If a name or a minimum was changed in different ways, choose the value to keep. The newest value never wins on its own.
4. **Review and confirm** creates one new revision. The original requests, your decisions, the documents they came from, and each scan record (what was read, what a person confirmed, and the image quality) are kept in **History**. If the inventory changed while you were reviewing, PaperLoop asks you to check the recalculated plan first.

## Use PaperLoop with no connection

1. Open PaperLoop once with a connection. The app stores its own files in the browser. The status at the bottom of the side menu (on a phone: **More**) says **Ready to work offline** when every file is stored. The very first visit always needs a connection.
2. After that, PaperLoop opens and works with no connection, including PDFs, the scanner, review, export, and import. A line at the top says **No connection. Your data is on this device.** Nothing waits to be sent, because nothing is ever sent.
3. To install it like an app, use your browser's **Install** or **Add to Home screen**. Offline use needs a secure address (HTTPS, or `localhost` for developers).
4. **Settings → Offline use** shows the connection as the browser reports it, whether every offline file is stored, the version, updates, and whether the browser agreed to keep your data. If some offline files are missing, **Repair offline files** restores them while you are online.

### Updates

A new version is downloaded in the background and offered with **A new version is ready** and **Update now**. An open tab reloads only when you choose. **Update now** is disabled when this tab or another responding PaperLoop tab reports unfinished work: an open window, a scan waiting to be submitted, or a transcription with typed text. Finish work in every tab first: a sleeping tab may not answer the check in time. Only the tab where you choose **Update now** reloads. Other tabs show **PaperLoop was updated in another tab**; an old feature that has not loaded yet may require a manual reload. Some browsers cannot check other tabs and ask you to confirm they have no unfinished work. A waiting version can also take over naturally after you close all PaperLoop tabs.

### Keeping your data

After you create or import your first workspace, PaperLoop asks the browser once to keep its data. Browsers can still remove stored site data, for example when space is low, when you clear site data, or after long periods without use on some phones. **Export** is your backup.

## Document timeline

Each document page has a **Timeline**: when it was created and from which revision, when it was received (scanned or typed, with the scan's image source and quality), and in which revision it was merged or rejected, or when it was cancelled. It is built only from what this device recorded. Adding to the review batch, individual review decisions, and discarded or duplicate scans are not recorded, and PaperLoop does not record who did each step.

## Back up before an upgrade

PaperLoop upgrades its database in the browser when a new version needs it. If an upgrade fails, the old data is kept unchanged. Still, keep a copy before updating:

1. Open **Workspaces**.
2. Choose **Export** on each workspace you want to keep. Each export is a JSON file with the full history and the documents.
3. Store the files somewhere safe. To restore, use **Import from a file** in any browser. Existing workspaces are never replaced; a file that already exists can be imported as a copy.

## Language and theme

**Settings** switches between English and Spanish and between the system, light, and dark themes. Changing the language never changes your data or your documents.

Setup instructions for developers are in the [README](../../README.md).

For the deployed technical candidate, follow the [physical and mobile acceptance protocol](physical-acceptance.md). Real printer, Android, iPhone and Safari checks remain pending until the owner records actual results. The integrated demo is separate from the early HTTPS candidate.
