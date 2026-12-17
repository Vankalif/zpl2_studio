"use strict";

const get = (id) => document.getElementById(id);
const demo = [
  "^XA", "^CI28",
  "^FO72,63^A0N,30,28^FDNORTHLINE / LOGISTICS^FS",
  "^FO870,59^GB258,62,4^FS",
  "^FO902,76^A0N,25,23^FDSHIPMENT^FS",
  "^FO72,145^GB1056,4,4^FS", "",
  "^FO72,192^A0N,28,26^FDORDER ID^FS",
  "^FO72,238^A0N,86,80^FD45001278^FS", "",
  "^FO72,374^A0N,27,25^FDROUTE^FS",
  "^FO72,414^A0N,44,40^FDMOW - 04^FS",
  "^FO630,374^A0N,27,25^FDPACKAGE^FS",
  "^FO630,414^A0N,44,40^FD01 / 03^FS",
  "^FO72,485^GB1056,4,4^FS", "",
  "^FO88,527^BY8,2,92^BCN,92,Y,N,N^FD>;45001278^FS",
  "^FO850,553^A0N,26,24^FDSTANDARD^FS", "^XZ"
].join("\n");

const matrixDemo = [
  "^XA", "^CI28", "^FO60,60", "^BXN,7,200,0,0,1,\\",
  "^FD\\1010460000000000221DEMO123\\191DEMO^FS", "^XZ"
].join("\n");

const commands = {
  "^XA": ["Начало формата", "Открывает описание этикетки.", "^XA", "^XA"],
  "^XZ": ["Конец формата", "Завершает описание этикетки.", "^XZ", "^XZ"],
  "^FO": ["Начало поля", "Задаёт начало поля относительно базовой точки этикетки.", "^FOx,y,z", "^FO72,63", ["X, точки", "Y, точки", "Выравнивание"]],
  "^FT": ["Позиция набора", "Задаёт точку набора. Для обычного текста она лежит на базовой линии.", "^FTx,y,z", "^FT72,93", ["X, точки", "Y, точки", "Выравнивание"]],
  "^PW": ["Ширина печати", "Задаёт ширину области печати в точках.", "^PWw", "^PW1200", ["Ширина, точки"]],
  "^LL": ["Длина этикетки", "Задаёт длину в точках. Значение Y применяет длину ко всем типам носителей. N применяет её к непрерывной ленте.", "^LLy,x", "^LL720,Y", ["Длина, точки", "Область применения"]],
  "^MN": ["Тип носителя", "N выбирает непрерывную ленту, Y или W — этикетки с зазором, M — чёрную метку, A — автоопределение.", "^MNa,b", "^MNY", ["Режим", "Смещение метки, точки"]],
  "^A": ["Шрифт поля", "Выбирает шрифт и ориентацию текста для поля.", "^Afo,h,w", "^A0N,30,28"],
  "^DF": ["Сохранение формата", "Сохраняет текущий блок как шаблон. В предпросмотре шаблон доступен по имени внутри этого скрипта.", "^DFd:o.x", "^DFE:ITEM.ZPL^FS", ["Имя формата"]],
  "^XF": ["Вызов формата", "Вставляет команды шаблона, ранее определённого через ^DF. Значения для полей передаются через ^FN и ^FD.", "^XFd:o.x", "^XFE:ITEM.ZPL^FS", ["Имя формата"]],
  "^FN": ["Номер поля", "Связывает поле шаблона с данными по одному номеру. В шаблоне это место для подстановки, а при вызове за номером следует ^FD.", "^FNn\"имя\"", "^FN1^FDVALUE^FS", ["Номер поля"]],
  "^FD": ["Данные поля", "Задаёт текст или данные штрихкода для активного поля.", "^FDa", "^FDORDER ID"],
  "^FS": ["Конец поля", "Завершает определение активного поля.", "^FS", "^FS"],
  "^GB": ["Прямоугольник или линия", "Рисует рамку, сплошной прямоугольник или линию в зависимости от размеров и толщины.", "^GBw,h,t,c,r", "^GB258,62,4", ["Ширина", "Высота", "Толщина", "Цвет", "Скругление"]],
  "^BY": ["Параметры штрихкода", "Задаёт ширину модуля, соотношение полос для применимых типов и высоту по умолчанию.", "^BYw,r,h", "^BY8,2,92", ["Модуль, точки", "Соотношение", "Высота, точки"]],
  "^BC": ["Штрихкод Code 128", "Выбирает линейный штрихкод Code 128 для поля.", "^BCo,h,f,g,e,m", "^BCN,92,Y,N,N", ["Ориентация", "Высота, точки", "Подпись", "Подпись сверху", "Контроль UCC", "Режим"]],
  "^BQ": ["QR-код", "Выбирает двумерный QR-код. Данные и их префикс передаются через ^FD.", "^BQa,b,c,d,e", "^BQN,2,5", ["Ориентация", "Модель", "Модуль", "Коррекция ошибок", "Маска"]],
  "^BX": ["Штрихкод Data Matrix", "Задаёт двумерный штрихкод. ECC 200 поддерживает FNC1 и специальные последовательности в ^FD. Предпросмотр также распознаёт \\<FNC1> и \\<GS>.",
    "^BXo,h,s,c,r,f,g,a", "^BXN,7,200,0,0,1,\\",
    ["Ориентация", "Модуль, точки", "Коррекция ошибок", "Столбцы", "Строки", "Формат", "Управляющий символ", "Форма"]],
  "^FH": ["Шестнадцатеричные данные поля", "Распознаёт байты в поле ^FD по указанному символу перед парой hex-цифр.", "^FHa", "^FH_^FD_41^FS"],
  "^CF": ["Шрифт по умолчанию", "Задаёт шрифт и его размеры для текстовых полей.", "^CFf,h,w", "^CF0,30,25"],
  "^FW": ["Ориентация по умолчанию", "Задаёт ориентацию для полей со ссылкой на ориентацию по умолчанию.", "^FWr,z", "^FWN"],
  "^FX": ["Комментарий", "Добавляет примечание к формату.", "^FXтекст", "^FX Example^FS"],
  "^GF": ["Растровая графика", "Включает растровое изображение в поле этикетки.", "^GFa,b,c,d,data", "^GFA,1,1,1,FF"],
  "^CI": ["Кодировка текста", "Выбирает кодировку. Значение 28 указывает UTF‑8. Для символов требуется подходящий шрифт.", "^CIa[,s1,d1,…]", "^CI28", ["Кодировка"]],
  "^LH": ["Базовая точка этикетки", "Смещает начало координат формата в точках.", "^LHx,y", "^LH0,0", ["X, точки", "Y, точки"]]
};

let sourceRequest = 0;
let tokens = [];
let renderTimer;
const sourceLimit = 500_000;
const editor = createZplEditor(get("editor"), (update) => {
  if (update.docChanged) {
    sourceRequest++;
    readTokens();
    clearTimeout(renderTimer);
    renderTimer = setTimeout(updatePreview, 130);
  }
  updateCursor();
});

function readTokens() {
  const doc = editor.state.doc;
  tokens = doc.length <= sourceLimit ? ZplEngine.tokenize(doc.toString()) : [];
}

function updateCursor() {
  const offset = editor.state.selection.main.head;
  const line = editor.state.doc.lineAt(offset);
  get("cursor-position").textContent = "Строка " + line.number + ", стлб " + (offset - line.from + 1);
  let start = 0;
  let end = tokens.length;
  while (start < end) {
    const middle = (start + end) >>> 1;
    if (tokens[middle].start <= offset) start = middle + 1;
    else end = middle;
  }
  const token = tokens[start - 1];
  explain(token?.line === line.number ? token : null);
}

function explainMatrix(args) {
  const [o, h, s, c, r, f, g, a] = args;
  const angle = {N: "0°", R: "90°", I: "180°", B: "270°"}[o];
  let control;
  try {
    const symbol = ZplEngine.escapeCharacter(g);
    control = "«" + symbol + "»" + (s === "200" ? " («" + symbol + "1» — FNC1)" : "");
  } catch {
    control = "ожидается один символ";
  }
  const automatic = (value) => !value || value === "0" ? "авто" : value;
  const parts = [
    "Ориентация " + (angle ? o + " (" + angle + ")" : o || "по умолчанию"),
    "модуль " + (h && h !== "0" ? h + " точек" : "по ^BY"),
    "коррекция ECC " + (s || "0"),
    "столбцы: " + automatic(c),
    "строки: " + automatic(r),
    "формат " + (f || "6") + (s === "200" ? " (игнорируется при ECC 200)" : ""),
    "управляющий символ " + control,
    "форма: " + (a === "2" ? "прямоугольник" : a === "1" || !a ? "квадрат" : a),
  ];
  return parts.join(" · ") + ".";
}

function explain(token) {
  const identifier = token?.code || "";
  const catalogueId = identifier.startsWith("^A") && identifier !== "^A@" ? "^A" : identifier;
  const entry = commands[catalogueId];
  get("command-id").hidden = !identifier;
  get("command-id").textContent = identifier;
  get("command-name").textContent = entry ? entry[0] : identifier ? "Нет в справочнике" : "Выберите команду";
  get("command-description").textContent = entry ? entry[1] : identifier ? "Проверьте команду в полном руководстве Zebra." : "Поместите курсор на команду ZPL II.";
  get("command-syntax").textContent = entry ? entry[2] : "—";
  get("command-example").textContent = entry && entry[3] !== entry[2] ? entry[3] : "";
  let context = "—";
  if (token) {
    const args = token.raw.trim();
    const display = args.length > 180 ? args.slice(0, 180) + "…" : args;
    context = identifier + display;
    if (entry?.[4] && args) {
      const interpreted = token.args.slice(0, entry[4].length).flatMap((value, i) =>
        value ? [entry[4][i] + " = " + value.slice(0, 60)] : []);
      if (interpreted.length) context = interpreted.join(" · ");
    }
    if (identifier === "^BX") context = explainMatrix(token.args);
  }
  get("command-context").textContent = context;
}

function insertControl(name) {
  const {from, to} = editor.state.selection.main;
  const field = ZplEngine.controlFields(tokens).find(f => f.from <= from && to <= f.to);
  if (!field || (name === "FNC1" && !field.escape)) {
    get("editor-info").textContent = name === "GS" ? "Поставьте курсор в данные ^FD" : "Поставьте курсор в ^FD поля Data Matrix (^BX)";
    editor.focus();
    return;
  }
  const {escape, hex} = field;
  let insert = hex ? hex + "1D" : "\x1d";
  if (name === "FNC1") {
    insert = (escape === hex ? hex + escape.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0") : escape) + "1";
  }
  editor.dispatch({changes: {from, to, insert}, selection: {anchor: from + insert.length}, scrollIntoView: true, userEvent: "input"});
  get("editor-info").textContent = "UTF‑8";
  editor.focus();
}

get("insert-gs").addEventListener("click", () => insertControl("GS"));
get("insert-fnc1").addEventListener("click", () => insertControl("FNC1"));

function setSource(value, name, caret = 0, focus = true) {
  const previous = editor.state.doc.length;
  editor.dispatch({
    changes: {from: 0, to: previous, insert: value},
    selection: {anchor: caret},
    scrollIntoView: true,
  });
  get("source-name").textContent = name;
  get("editor-info").textContent = "UTF‑8";
  updateCursor();
  clearTimeout(renderTimer);
  updatePreview();
  if (focus) editor.focus();
}

get("restore-sample").addEventListener("click", () => {
  sourceRequest++;
  setSource(demo, "example.zpl", demo.indexOf("^FO"));
});
get("matrix-sample").addEventListener("click", () => {
  sourceRequest++;
  setSource(matrixDemo, "datamatrix.zpl", matrixDemo.indexOf("^BX"));
});
get("clear-source").addEventListener("click", () => {
  sourceRequest++;
  setSource("", "Без имени");
});
get("open-source").addEventListener("click", () => get("source-file").click());
get("source-file").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const request = ++sourceRequest;
  try {
    if (!/\.(zpl|txt)$/i.test(file.name)) throw new Error("Выберите файл ZPL или TXT");
    if (file.size > 2 * 1024 * 1024) throw new Error("Файл превышает 2 МБ");
    const value = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    if (request === sourceRequest) setSource(value, file.name);
  } catch (error) {
    if (request !== sourceRequest) return;
    get("editor-info").textContent = error instanceof TypeError ? "Требуется файл в UTF‑8" : error.message;
  }
});
get("copy-source").addEventListener("click", async () => {
  const text = editor.state.doc.toString();
  try {
    await navigator.clipboard.writeText(text);
    get("editor-info").textContent = "Скопировано";
  } catch {
    editor.dispatch({selection: {anchor: 0, head: text.length}});
    editor.focus();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch { /* Keep the native selection active. */ }
    get("editor-info").textContent = copied ? "Скопировано" : "Текст выделен · Ctrl+C для копирования";
  }
});

const referenceList = get("reference-list");
const referenceRows = [];
for (const [id, [name, description, syntax, example]] of Object.entries(commands)) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  const command = document.createElement("code");
  command.className = "ref-code";
  command.textContent = id;
  const title = document.createElement("span");
  title.className = "ref-name";
  title.textContent = name;
  const chevron = document.createElement("span");
  chevron.className = "chevron";
  chevron.setAttribute("aria-hidden", "true");
  summary.append(command, title, chevron);
  const body = document.createElement("div");
  body.className = "ref-detail";
  body.textContent = description;
  for (const text of [syntax, example].filter((part, index, parts) => parts.indexOf(part) === index)) {
    const row = document.createElement("code");
    row.textContent = text;
    body.append(row);
  }
  details.append(summary, body);
  referenceList.append(details);
  referenceRows.push({ details, search: [id, name, description].join(" ").toLocaleLowerCase("ru") });
}
const noResults = document.createElement("p");
noResults.className = "reference-empty";
noResults.textContent = "Команды не найдены.";
referenceList.append(noResults);

function filterReference() {
  const terms = get("reference-query").value.trim().toLocaleLowerCase("ru").split(/\s+/);
  let count = 0;
  for (const row of referenceRows) {
    const matches = terms.every((term) => row.search.includes(term));
    row.details.hidden = !matches;
    if (matches) count++;
  }
  referenceList.scrollTop = 0;
  noResults.hidden = count > 0;
  get("reference-count").textContent = "Команд: " + count;
}

get("reference-query").addEventListener("input", filterReference);

const label = get("label");
const ink = get("label-ink");
const stage = get("stage");
const image = get("label-image");
const mediaStrip = get("media-strip");
const mediaGap = get("media-gap");
const mediaNext = get("media-next");
const mediaMark = get("media-mark");
let activeIndex = 0;
let result = {pages: [], diagnostics: []};
const mediaType = get("media-type");
const paperFields = [
  ["dpi", "dpi"], ["paper-width", "width"], ["paper-height", "height"],
  ["paper-gap", "gap"], ["paper-left-gap", "leftGap"], ["paper-right-gap", "rightGap"],
  ["paper-mark", "mark"],
].map(([id, property]) => [property, get(id)]);
const paper = {type: mediaType.value};
for (const [property, field] of paperFields) {
  paper[property] = field.value && field.validity.valid ? field.valueAsNumber : Number(field.defaultValue);
  field.value = paper[property];
}
const zoomReference = {width: 100, height: 60};
let geometry = ZplEngine.mediaGeometry(null, paper);
const displayNumber = new Intl.NumberFormat("ru-RU", {maximumFractionDigits: 1});

function physicalSize(dots) {
  return displayNumber.format(dots * 25.4 / paper.dpi);
}
const background = get("background-type");
const imageFile = get("image-file");
const imageOpacity = get("image-opacity");
const imageScale = get("image-scale");
const imageX = get("image-x");
const imageY = get("image-y");
let zoom = 100;
let loadedImage = null;
let imageRequest = 0;

function updatePreview() {
  const doc = editor.state.doc;
  result = doc.length > sourceLimit
    ? {pages: [], diagnostics: [{line: 1, start: 0, code: "", message: "Для предпросмотра доступно до 500 000 символов."}]}
    : ZplEngine.parse(doc.toString(), paper, tokens);
  activeIndex = Math.max(0, Math.min(activeIndex, result.pages.length - 1));
  renderCurrentLabel();
}

function renderCurrentLabel() {
  const page = result.pages[activeIndex];
  const issues = ZplEngine.render(ink, page, paper.dpi);
  geometry = ZplEngine.mediaGeometry(page, paper);
  const {type, width, height, printWidth, printHeight, pitch} = geometry;
  const widthMm = type === "continuous" ? physicalSize(width) : displayNumber.format(paper.width);
  const heightMm = type === "continuous" ? physicalSize(height) : displayNumber.format(paper.height);
  get("page-dimensions").textContent = widthMm + " × " + heightMm + " мм · " + width + " × " + height + " точек";
  let note = "Координаты ZPL заданы в точках. DPI определяет физический размер.";
  if (type === "gap") {
    note = "Зазор " + displayNumber.format(paper.gap) + " мм · шаг " + displayNumber.format(paper.height + paper.gap) + " мм · " + pitch + " точек";
  } else if (type === "mark") {
    note = "Чёрная метка на обороте " + displayNumber.format(paper.mark) + " мм · шаг " + heightMm + " мм · " + pitch + " точек";
  }
  if (type !== "continuous" && (paper.leftGap || paper.rightGap)) {
    note += " · ширина ленты " + displayNumber.format(paper.leftGap + paper.width + paper.rightGap) + " мм";
  }
  if (page && (printWidth !== width || printHeight !== height)) {
    note += " · область ZPL " + printWidth + " × " + printHeight + " точек";
    if (printWidth > width || printHeight > height) note += " · выход за край этикетки";
  }
  get("preview-note").textContent = note;
  mediaStrip.dataset.type = type;
  mediaGap.hidden = type !== "gap";
  mediaNext.hidden = type === "continuous";
  mediaMark.hidden = type !== "mark";
  ink.style.width = (100 * printWidth / width) + "%";
  ink.style.height = (100 * printHeight / height) + "%";
  get("preview-empty").hidden = Boolean(page);
  get("preview-empty").textContent = editor.state.doc.length ? "Нет этикеток для предпросмотра" : "Введите формат ^XA … ^XZ";
  ink.hidden = !page;
  get("page-controls").hidden = result.pages.length < 2;
  get("page-number").textContent = (activeIndex + 1) + " / " + result.pages.length;
  get("previous-label").disabled = activeIndex === 0;
  get("next-label").disabled = activeIndex >= result.pages.length - 1;

  updateZoom();
  updateBackground();
  showDiagnostics([...result.diagnostics, ...issues]);
}

function showDiagnostics(issues) {
  const panel = get("diagnostics");
  panel.hidden = issues.length === 0;
  get("diagnostics-count").textContent = "(" + issues.length + (result.clipped ? "+" : "") + ")";
  get("format-status").textContent = "Форматов: " + result.pages.length + " · замечаний: " + issues.length + (result.clipped ? "+" : "");
  const list = get("diagnostic-list");
  list.replaceChildren(...issues.map(({line, start, code, message}) => {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn-plain";
    button.textContent = "Строка " + line + (code ? " · " + code : "") + " · " + message;
    button.addEventListener("click", () => {
      editor.dispatch({selection: {anchor: Math.min(start, editor.state.doc.length)}, scrollIntoView: true});
      editor.focus();
    });
    li.append(button);
    return li;
  }));
}

function updateZoom() {
  const padding = 46;
  const {type, width, height, gap, leftGap, rightGap, mark} = geometry;
  const next = type === "continuous" ? 0 : Math.min(height / 5, 12 * paper.dpi / 25.4);
  const mmPerDot = 25.4 / paper.dpi;
  // The 100% scale fits a fixed reference size, so editing the stock cannot rescale its contents.
  const scaleMm = Math.max(.01, Math.min((stage.offsetWidth - padding) / zoomReference.width,
    (stage.offsetHeight - padding) / zoomReference.height));
  const scaleDots = scaleMm * mmPerDot * zoom / 100;
  mediaStrip.style.paddingLeft = leftGap * scaleDots + "px";
  mediaStrip.style.paddingRight = rightGap * scaleDots + "px";
  label.style.width = width * scaleDots + "px";
  label.style.height = height * scaleDots + "px";
  mediaGap.style.height = gap * scaleDots + "px";
  mediaNext.style.height = next * scaleDots + "px";
  mediaMark.style.top = (height - mark) * scaleDots + "px";
  mediaMark.style.height = mark * scaleDots + "px";
  get("zoom-reset").textContent = zoom + "%";
  get("preview-status").textContent = "Предпросмотр " + zoom + "%";
  get("zoom-out").disabled = zoom === 50;
  get("zoom-in").disabled = zoom === 200;
}

function changeZoom(next) {
  zoom = Math.max(50, Math.min(next, 200));
  updateZoom();
  stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
}

function offsetValue(field) {
  return Math.max(-9999, Math.min(9999, field.valueAsNumber || 0));
}

function updateBackground() {
  const type = background.value;
  get("color-option").hidden = type !== "color";
  get("image-options").hidden = type !== "image";
  get("opacity-value").value = imageOpacity.value + "%";
  get("scale-value").value = imageScale.value + "%";
  label.classList.toggle("checker", type === "transparent");
  label.style.backgroundColor = type === "color" ? get("background-color").value : "";
  image.hidden = !(type === "image" && loadedImage);
  get("remove-image").disabled = !loadedImage;
  get("choose-image").textContent = loadedImage ? "Заменить" : "Загрузить изображение";
  if (!loadedImage) return;

  const {width, height} = loadedImage;
  const {width: labelWidth, height: labelHeight} = geometry;
  const fitMode = get("image-fit").value;
  const horizontalFit = labelWidth / width;
  const verticalFit = labelHeight / height;
  let fit = 1;
  if (fitMode === "contain") fit = Math.min(horizontalFit, verticalFit);
  if (fitMode === "cover") fit = Math.max(horizontalFit, verticalFit);
  const scale = fit * Number(imageScale.value) / 100;
  const imageWidth = width * scale;
  const imageHeight = height * scale;
  image.style.width = (imageWidth / labelWidth * 100) + "%";
  image.style.height = (imageHeight / labelHeight * 100) + "%";
  image.style.left = ((labelWidth / 2 + offsetValue(imageX) - imageWidth / 2) / labelWidth * 100) + "%";
  image.style.top = ((labelHeight / 2 + offsetValue(imageY) - imageHeight / 2) / labelHeight * 100) + "%";
  image.style.opacity = Number(imageOpacity.value) / 100;
}

function setImageStatus(message) {
  get("image-status").textContent = message;
  get("image-status").hidden = !message;
}

async function checkImageFormat(file) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const has = (pattern, offset = 0) => pattern.every((byte, index) => head[index + offset] === byte);
  const isPng = has([137, 80, 78, 71, 13, 10, 26, 10]);
  const isJpeg = has([255, 216, 255]);
  const isWebp = has([82, 73, 70, 70]) && has([87, 69, 66, 80], 8);
  if (!isPng && !isJpeg && !isWebp) throw new Error("Поддерживаются изображения PNG, JPEG и WebP.");
}

function removeImage() {
  imageRequest++;
  if (loadedImage) URL.revokeObjectURL(loadedImage.url);
  loadedImage = null;
  image.removeAttribute("src");
  get("image-name").textContent = "PNG, JPEG или WebP · до 12 МБ";
  setImageStatus("");
  updateBackground();
}

imageFile.addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const request = ++imageRequest;
  let url;
  try {
    setImageStatus("");
    if (file.size > 12 * 1024 * 1024) throw new Error("Выберите изображение размером до 12 МБ.");
    await checkImageFormat(file);
    if (request !== imageRequest) return;
    // Decode separately so an invalid replacement leaves the current image visible.
    url = URL.createObjectURL(file);
    const candidate = new Image();
    candidate.src = url;
    try {
      await candidate.decode();
    } catch {
      throw new Error("Браузер не смог открыть изображение. Проверьте, что файл исправен.");
    }
    if (request !== imageRequest) return;
    const width = candidate.naturalWidth;
    const height = candidate.naturalHeight;
    if (!width || !height || width * height > 16000000) throw new Error("Поддерживаются изображения до 16 мегапикселей.");
    if (loadedImage) URL.revokeObjectURL(loadedImage.url);
    loadedImage = { url, width, height };
    image.src = url;
    url = null;
    get("image-name").textContent = file.name + " · " + width + " × " + height + " px";
    updateBackground();
  } catch (error) {
    if (request === imageRequest) setImageStatus(error.message);
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
});

get("choose-image").addEventListener("click", () => imageFile.click());
get("remove-image").addEventListener("click", () => {
  removeImage();
  get("choose-image").focus();
});
get("reset-background").addEventListener("click", () => {
  background.value = "white";
  get("background-color").value = "#dccfff";
  get("image-fit").value = "contain";
  imageOpacity.value = "100";
  imageScale.value = "100";
  imageX.value = "0";
  imageY.value = "0";
  removeImage();
});
for (const id of ["background-color", "image-opacity", "image-scale", "image-x", "image-y"]) {
  get(id).addEventListener("input", updateBackground);
}
for (const field of [imageX, imageY]) {
  field.addEventListener("change", () => {
    field.value = Math.round(offsetValue(field));
    updateBackground();
  });
}
for (const id of ["background-type", "image-fit"]) {
  get(id).addEventListener("change", updateBackground);
}
const previewSettings = get("preview-settings");
document.addEventListener("pointerdown", (event) => {
  if (previewSettings.open && !previewSettings.contains(event.target)) previewSettings.open = false;
});
previewSettings.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !previewSettings.open) return;
  event.preventDefault();
  previewSettings.open = false;
  previewSettings.querySelector("summary").focus();
});
get("zoom-out").addEventListener("click", () => changeZoom(zoom - 25));
get("zoom-in").addEventListener("click", () => changeZoom(zoom + 25));
get("zoom-reset").addEventListener("click", () => changeZoom(100));
new ResizeObserver(updateZoom).observe(stage);

function syncPaperControls() {
  const continuous = paper.type === "continuous";
  get("paper-width-label").textContent = continuous ? "Ширина ленты, мм" : "Ширина этикетки, мм";
  get("paper-height-label").textContent = continuous ? "Длина по умолчанию, мм" : "Высота этикетки, мм";
  get("paper-gap-row").hidden = paper.type !== "gap";
  get("paper-left-gap-row").hidden = continuous;
  get("paper-right-gap-row").hidden = continuous;
  get("paper-mark-row").hidden = paper.type !== "mark";
  const mark = get("paper-mark");
  mark.max = paper.height;
  if (paper.mark > paper.height) {
    paper.mark = paper.height;
    mark.value = paper.mark;
  }
  const preset = get("paper-preset");
  const size = paper.width + "x" + paper.height;
  preset.value = [...preset.options].some((option) => option.value === size) ? size : "";
}

function applyPaperSettings() {
  syncPaperControls();
  clearTimeout(renderTimer);
  updatePreview();
}

mediaType.addEventListener("change", () => {
  paper.type = mediaType.value;
  applyPaperSettings();
});
get("paper-preset").addEventListener("change", (event) => {
  if (!event.target.value) {
    get("paper-width").focus();
    return;
  }
  const [width, height] = event.target.value.split("x").map(Number);
  paper.width = width;
  paper.height = height;
  get("paper-width").value = width;
  get("paper-height").value = height;
  applyPaperSettings();
});
for (const [property, input] of paperFields) {
  input.addEventListener("input", () => {
    if (!input.value || !input.validity.valid) return;
    paper[property] = input.valueAsNumber;
    applyPaperSettings();
  });
  input.addEventListener("change", () => { input.value = paper[property]; });
}
get("previous-label").addEventListener("click", () => {
  if (activeIndex > 0) {
    activeIndex--;
    renderCurrentLabel();
  }
});
get("next-label").addEventListener("click", () => {
  if (activeIndex < result.pages.length - 1) {
    activeIndex++;
    renderCurrentLabel();
  }
});
syncPaperControls();
setSource(demo, "example.zpl", demo.indexOf("^FO"), false);
filterReference();
