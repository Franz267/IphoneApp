// Scuotendo l'iPhone compare "Annulla inserimento" se il telefono ha in memoria
// qualcosa scritto con la tastiera, e in palestra capita di continuo. Dal web non
// si può spegnere: qui i numeri li scrive l'app al posto della tastiera, così
// iOS non ha niente da annullare. Solo campi numerici: nei testi servono
// correttore e accenti della tastiera vera.
const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;

export function initNoShakeUndo(): void {
  document.addEventListener('beforeinput', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || !/^(decimal|numeric)$/.test(el.inputMode)) return;
    if (!e.cancelable || e.isComposing) return;
    let start = el.selectionStart;
    let end = el.selectionEnd;
    if (start === null || end === null) return; // type="number" non dice dov'è il cursore

    let text = '';
    if (e.inputType === 'insertText' && e.data) text = e.data;
    else if (e.inputType === 'deleteContentBackward') { if (start === end) start = Math.max(0, start - 1); }
    else if (e.inputType === 'deleteContentForward') { if (start === end) end = Math.min(el.value.length, end + 1); }
    else return;

    e.preventDefault();
    if (!text && start === end) return;
    const caretFromEnd = el.value.length - end;
    setValue.call(el, el.value.slice(0, start) + text + el.value.slice(end));
    el.dispatchEvent(new Event('input', { bubbles: true })); // React aggiorna lo stato
    // Contato dalla fine: resta giusto anche se il campo scarta il carattere
    const caret = Math.max(0, el.value.length - caretFromEnd);
    el.setSelectionRange(caret, caret);
  }, true);
}
