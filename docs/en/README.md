**English** | [Español](../es/README.md)

# PaperLoop user guide

This guide describes the app as of Phase 04. Everything is stored in your browser on this device. Nothing is sent to a server or synced to other devices.

## Inventory workspaces

1. Open **Workspaces** and create a workspace, or add the example with 10 boxes.
2. In **Inventory**, add items. Stock changes need a reason, and each change creates a new revision you can inspect in **History**.
3. Archived workspaces are read-only. Only archived workspaces can be deleted, and deletion cannot be undone.

## Physical documents (branches)

A document is a copy of part of the inventory, taken from one revision. People work on the paper; you type in what comes back.

1. In **Documents**, choose **New document**, select the items, and choose the document language. The document keeps the values of that revision, even if the inventory changes later.
2. Give the paper to the person doing the work. Write the document ID on it. Printing and QR codes arrive in Phase 05.
3. When the paper comes back, type its ID under **Returned document** (or open the document) and choose **Transcribe**. Fill in only what is written: withdrawals, stock received, and corrections to a name or a minimum. This is manual transcription. Nothing is scanned.
4. Submitting the same content again changes nothing. Different content for the same document is refused, so check the transcription before you submit it. A submitted document cannot be corrected; issue a new document instead.

## Review and conflicts

1. **Conflicts** shows the review batch: the documents waiting to be merged, compared with their base revision and with the current inventory.
2. If several documents ask for more stock than there is, or one asks for more than is left now, PaperLoop shows the shortage and waits for your decision. Allocate an amount to each request (never more than requested, and never more than available in total) or reject requests with a reason. Stock received on documents in the same batch is not counted until it is merged.
3. If a name or a minimum was changed in different ways, choose the value to keep. The newest value never wins on its own.
4. **Review and confirm** creates one new revision. The original requests, your decisions, and the documents they came from are kept in **History**. If the inventory changed while you were reviewing, PaperLoop asks you to check the recalculated plan first.

## Back up before an upgrade

PaperLoop upgrades its database in the browser when a new version needs it. If an upgrade fails, the old data is kept unchanged. Still, keep a copy before updating:

1. Open **Workspaces**.
2. Choose **Export** on each workspace you want to keep. Each export is a JSON file with the full history and the documents.
3. Store the files somewhere safe. To restore, use **Import from a file** in any browser. Existing workspaces are never replaced; a file that already exists can be imported as a copy.

## Language and theme

**Settings** switches between English and Spanish and between the system, light, and dark themes. Changing the language never changes your data or your documents.

Setup instructions for developers are in the [README](../../README.md).
