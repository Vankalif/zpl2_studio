import {EditorState, Prec, StateField} from "@codemirror/state";
import {Decoration, WidgetType, EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter,
  highlightSpecialChars, keymap, lineNumbers} from "@codemirror/view";
import {defaultKeymap, history, historyKeymap} from "@codemirror/commands";
import {searchKeymap} from "@codemirror/search";
import {HighlightStyle, StreamLanguage, syntaxHighlighting} from "@codemirror/language";
import {tags} from "@lezer/highlight";

class ControlWidget extends WidgetType {
  constructor(name, raw) {
    super();
    this.name = name;
    this.raw = raw;
  }
  eq(other) { return this.name === other.name && this.raw === other.raw; }
  toDOM() {
    const tag = document.createElement("span");
    tag.className = "cm-zpl-control";
    tag.textContent = this.name;
    tag.title = this.raw === "\x1d" ? "GS (ASCII 29)" : this.raw;
    return tag;
  }
}

function decorateControls(doc) {
  if (doc.length > 500000) return Decoration.none;
  const source = doc.toString();
  const fields = ZplEngine.controlFields(ZplEngine.tokenize(source));
  return Decoration.set(ZplEngine.controlRanges(source, fields).map(({from, to, name}) =>
    Decoration.replace({widget: new ControlWidget(name, source.slice(from, to))}).range(from, to)), true);
}

const controls = StateField.define({
  create: state => decorateControls(state.doc),
  update: (value, tr) => tr.docChanged ? decorateControls(tr.newDoc) : value,
  provide: field => [
    EditorView.decorations.from(field),
    EditorView.atomicRanges.of(view => view.state.field(field)),
  ],
});

const zplLanguage = StreamLanguage.define({
  startState: () => ({data: false}),
  token(stream, state) {
    const command = stream.match(/[\^~][A-Z][A-Z0-9@]/);
    if (command) {
      state.data = command[0] === "^FD" || command[0] === "^FX";
      return "keyword";
    }
    if (stream.eatSpace()) return null;
    stream.next();
    while (!stream.eol() && !/[\^~]/.test(stream.peek())) stream.next();
    return state.data ? "string" : "number";
  },
});

const styles = HighlightStyle.define([
  {tag: tags.keyword, color: "var(--code-keyword)", fontWeight: "600"},
  {tag: tags.string, color: "var(--code-data)"},
  {tag: tags.number, color: "var(--code-number)"},
]);

globalThis.createZplEditor = (parent, onUpdate) => new EditorView({
  parent,
  state: EditorState.create({
    extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(),
      drawSelection(), Prec.high(controls), highlightSpecialChars(), history(), zplLanguage,
      syntaxHighlighting(styles), keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
      EditorView.contentAttributes.of({
        "aria-label": "Исходный код ZPL II", spellcheck: "false", autocapitalize: "off",
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged || update.selectionSet) onUpdate(update);
      }),
    ],
  }),
});
