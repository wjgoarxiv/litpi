# Checking a page

For "does this page work" or "check my change". Do the cheap checks on every page, and the others when the page has the
thing (a form, a list, a login). Each check is a step, a look, and a picture when it matters.

## Always

1. **Two sizes.** 1280 by 800 and 390 by 844. Look for text cut off, controls pushed out of the screen, sideways
   scrolling (`document.documentElement.scrollWidth > innerWidth` is true when the page scrolls sideways), and a fixed
   bar that covers content.
2. **The first load.** Console errors, failed requests, and responses with a status of 400 or more. Sort them (below).
3. **The keyboard alone.** Press Tab through the page. Every control must be reachable, in a sensible order, with a
   visible focus. Enter and Space must work on buttons, Escape must close a dialog. A control you can only click is a
   defect.
4. **Reload in the middle** of a task, and the browser's back button. Does the page keep the state it promises, or
   send the user to an odd place?

## When the page has a form

- Submit it empty: is there a message, is it next to the field, is it clear which field?
- A wrong entry (letters in a number field, an address without `@`, a very long text, a text with quotes and `<`).
- A right entry: what is the visible result, and does the data show up where it should?
- Press the submit button twice, quickly. Two records mean a missing guard.
- Korean input: type a Korean name or a sentence. Check it is shown and saved the same, and that the field does not
  fire on every half-formed syllable.

## When the page has states

Loading (slow the request with a route that waits), empty (no data), error (abort the request), long (a hundred rows, a
long name), and offline (`context.setOffline(true)`). A page that only works with a fast network and a short list is
unfinished.

## When there is a login

Use a test account the user names. Check what a logged-out visitor sees at a deep link, and that after login they land
where they meant to go. Do not try other people's addresses or guessed ids.

## Which console and network lines matter

- an uncaught exception, `TypeError`, `ReferenceError`: a defect; give the line and the step that made it
- a failed request to the project's own API (4xx, 5xx, aborted): a defect or a design question; say which request and
  what the page did about it
- a missing image, font or stylesheet of the project: a defect; the picture shows the effect
- `favicon.ico` 404: a nit; one line at the end
- third-party scripts blocked, ad or tracker failures: usually the setup; mention once
- a deprecation warning from a library: a note, only if the user asked for a full review
- a warning that is the same line 200 times: one finding with a count, not 200 findings

## Sample report

```
Checked http://127.0.0.1:5173/settings, 1280x800 and 390x844, headless, fresh profile.
Works: saving the display name (the page showed "Saved", reload kept the value).
Defects:
1. Narrow screen: the Save button sits under the fixed footer and cannot be pressed (shot: narrow-save.png).
2. Empty name: the form submits and the page shows "Saved" with an empty name (steps: clear the field, press Save).
3. Console: TypeError at settings.js:88 when the avatar upload is cancelled.
Not checked: login (no test account), the avatar upload with a real file.
Cleanup: browser closed, dev server (pid 41822) stopped.
```

State what you could not check. A report that lists only successes tells the user nothing about the rest.
