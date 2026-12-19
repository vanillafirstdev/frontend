// assets/js/main.js — entry module for index.html.
// Browsers resolve these imports themselves: no bundler, no node_modules.
import "./components/bookmark-card.js";
import { getBookmarks, addBookmark, removeBookmark, loadStarterList, clearSaved } from "./lib/store.js";
import { validateBookmark, showErrors } from "./lib/validate.js";

const form = document.getElementById("bookmark-form");
const list = document.getElementById("bookmark-list");
const listHeading = document.getElementById("list-heading");
const count = document.getElementById("bookmark-count");
const resetButton = document.getElementById("reset-bookmarks");
const resetDialog = document.getElementById("reset-dialog");
const resetError = document.getElementById("reset-error");

// The page's one piece of state. Every change replaces it and calls render().
let bookmarks = [];

// Fetched when Reset is clicked, used only if the visitor confirms.
let starterList = [];

function render() {
  const cards = bookmarks.map((bookmark) => {
    const card = document.createElement("bookmark-card");
    // setAttribute stores plain text; the component reads it back with textContent.
    card.setAttribute("bookmark-id", bookmark.id);
    card.setAttribute("label", bookmark.title);
    card.setAttribute("url", bookmark.url);
    card.setAttribute("note", bookmark.note || "");
    card.setAttribute("removable", "");
    return card;
  });

  if (cards.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No bookmarks yet. Add one above.";
    cards.push(empty);
  }

  list.replaceChildren(...cards);
  count.textContent = `(${bookmarks.length})`;
}

// render() replaces every card, so the Remove button that was just pressed is gone
// and focus with it. Without this, keyboard users are sent back to the top of the page.
function focusAfterRemove(index) {
  const buttons = list.querySelectorAll('bookmark-card button[aria-label^="Remove "]');
  // The next card has moved into the removed one's place. If the last card was
  // removed, use the new last one. If none are left, use the list's heading.
  const target = buttons[index] ?? buttons[buttons.length - 1] ?? listHeading;
  target.focus();
}

function warnIfNotSaved(saved) {
  if (!saved && !document.getElementById("storage-warning")) {
    const warning = document.createElement("p");
    warning.id = "storage-warning";
    warning.className = "notice";
    warning.textContent = "This browser is blocking storage, so changes will be lost when you leave the page.";
    list.before(warning);
  }
}

form.addEventListener("submit", (event) => {
  // Stop the browser sending the form anywhere: this page handles it.
  event.preventDefault();

  const errors = validateBookmark(form);
  showErrors(form, errors);
  if (Object.keys(errors).length > 0) return;

  const result = addBookmark(bookmarks, {
    title: form.elements.title.value,
    url: form.elements.url.value,
    note: form.elements.note.value,
  });
  bookmarks = result.bookmarks;
  warnIfNotSaved(result.saved);
  render();
  form.reset();
  form.elements.title.focus();
});

// One listener for every card's Remove button (event delegation).
list.addEventListener("bookmark-remove", (event) => {
  const index = bookmarks.findIndex((bookmark) => bookmark.id === event.detail.id);
  const result = removeBookmark(bookmarks, event.detail.id);
  bookmarks = result.bookmarks;
  warnIfNotSaved(result.saved);
  render();
  focusAfterRemove(index);
});

// Holding Enter clicks a button repeatedly. Focus now lands on the next Remove
// button, so without this one long press could delete several bookmarks.
list.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.repeat) event.preventDefault();
});

// Reset, step 1: fetch the starter list, then ask. Fetching first means a failed
// request can't leave the visitor with their bookmarks deleted and no replacement.
resetButton.addEventListener("click", async () => {
  resetError.hidden = true;
  resetError.textContent = "";

  try {
    starterList = await loadStarterList();
  } catch (error) {
    resetError.textContent = `Couldn't load the starter list, so nothing was changed: ${error.message}`;
    resetError.hidden = false;
    return;
  }
  resetDialog.showModal();
});

// Reset, step 2: the dialog closed. Only the "Replace bookmarks" button gives "reset".
resetDialog.addEventListener("close", () => {
  const confirmed = resetDialog.returnValue === "reset";
  // Esc doesn't set a returnValue, so clear it or the last answer could be reused.
  resetDialog.returnValue = "";
  if (!confirmed) return;

  bookmarks = starterList;
  warnIfNotSaved(clearSaved());
  render();
});

// Start: load saved bookmarks, or the starter list from data/bookmarks.json.
try {
  bookmarks = await getBookmarks();
  render();
} catch (error) {
  const message = document.createElement("p");
  message.className = "notice";
  message.textContent = `Couldn't load bookmarks: ${error.message}`;
  list.replaceChildren(message);
}
