/* ZPL II subset interpreter and dot-coordinate canvas renderer. */
globalThis.ZplEngine = (() => {
  "use strict";

  const tokenPattern = /[\^~][A-Z][A-Z0-9@]/g;
  const rotations = {N: 0, R: 90, I: 180, B: 270};
  const maxPixels = 16_000_000;
  const maxDimension = 8_192;
  const maxLabels = 100;
  const encoder = new TextEncoder();
  const utf8 = new TextDecoder("utf-8", {fatal: true});
  const western = new TextDecoder("windows-1252");

  function tokenize(source) {
    const separators = [...source.matchAll(/^\s*\^(?:XA|XZ|CI|FO|FT|FS)[^\\\r\n]*\\[ \t]*$/gm)].length >= 2;
    const starts = [];
    for (const match of source.matchAll(tokenPattern)) {
      const previous = starts.at(-1)?.code;
      if ((previous === "^FD" || previous === "^FX") && match[0][0] === "~") continue;
      starts.push({code: match[0], start: match.index});
    }
    let line = 1;
    let nextNewline = source.indexOf("\n");
    return starts.map((token, index) => {
      while (nextNewline >= 0 && nextNewline < token.start) {
        line++;
        nextNewline = source.indexOf("\n", nextNewline + 1);
      }
      const end = starts[index + 1]?.start ?? source.length;
      let raw = source.slice(token.start + token.code.length, end);
      if (separators) raw = raw.replace(/\\(?=[ \t]*(?:\r?\n|$))/g, "");
      return {...token, end, line, raw, args: raw.trim().split(",").map((part) => part.trim())};
    });
  }

  function integer(value, fallback, min = 0, max = maxDimension) {
    if (value === undefined || value === "") return fallback;
    const parsed = Number(value);
    if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      throw new Error("Ожидается целое число от " + min + " до " + max + ".");
    }
    return parsed;
  }

  function choice(value, fallback, choices) {
    if (!value) return fallback;
    if (!choices.includes(value)) throw new Error("Допустимые значения: " + choices.join(", ") + ".");
    return value;
  }

  function orientation(value, fallback = "N") {
    return choice(value, fallback, ["N", "R", "I", "B"]);
  }

  function sizeInDots(mm, dpi) {
    return Math.max(1, Math.round(mm * dpi / 25.4));
  }

  function mediaGeometry(page, settings) {
    const type = settings.type || "continuous";
    const stockWidth = sizeInDots(settings.width, settings.dpi);
    const stockHeight = sizeInDots(settings.height, settings.dpi);
    const printWidth = page?.width ?? stockWidth;
    const printHeight = page?.height ?? stockHeight;
    const width = type === "continuous" ? printWidth : stockWidth;
    const height = type === "continuous" ? printHeight : stockHeight;
    const dotsPerMm = settings.dpi / 25.4;
    const gap = type === "gap" ? Math.round((settings.gap ?? 3) * dotsPerMm) : 0;
    const leftGap = type === "continuous" ? 0 : Math.round((settings.leftGap ?? 0) * dotsPerMm);
    const rightGap = type === "continuous" ? 0 : Math.round((settings.rightGap ?? 0) * dotsPerMm);
    const mark = type === "mark" ? sizeInDots(Math.min(settings.mark ?? 3, settings.height), settings.dpi) : 0;
    const rollWidth = leftGap + width + rightGap;
    return {type, width, height, gap, leftGap, rightGap, rollWidth, mark, pitch: height + gap, printWidth, printHeight};
  }

  function newField() {
    return {x: 0, y: 0, baseline: false, data: null, mark: null, font: null, hex: null};
  }

  function readData(raw, hex, encoding) {
    // Physical line breaks delimit ZPL statements. Escaped control bytes remain in the field.
    const text = raw.replace(/[\r\n]/g, "");
    if (!hex) return text;
    const bytes = [];
    for (let i = 0; i < text.length;) {
      const pair = text.slice(i + 1, i + 3);
      if (text[i] === hex && /^[0-9a-f]{2}$/i.test(pair)) {
        bytes.push(parseInt(pair, 16));
        i += 3;
      } else {
        const char = String.fromCodePoint(text.codePointAt(i));
        if (encoding === 28) bytes.push(...encoder.encode(char));
        else if (char.codePointAt(0) <= 255) bytes.push(char.codePointAt(0));
        else throw new Error("Для Unicode в полях ^FH укажите ^CI28.");
        i += char.length;
      }
    }
    return (encoding === 28 ? utf8 : western).decode(Uint8Array.from(bytes));
  }

  function dataMatrixText(text, escape, encoding) {
    let encoded = "";
    function byte(value) {
      // Escape the BWIPP parse introducer as decimal, including literal '^'.
      encoded += value >= 32 && value <= 126 && value !== 94
        ? String.fromCharCode(value) : "^" + String(value).padStart(3, "0");
    }
    for (let i = 0; i < text.length;) {
      // Some exports spell the GS1 control characters as escaped annotations.
      if (text.startsWith("\\<FNC1>", i)) {
        encoded += "^FNC1";
        i += "\\<FNC1>".length;
        continue;
      }
      if (text.startsWith("\\<GS>", i)) {
        byte(29);
        i += "\\<GS>".length;
        continue;
      }
      const char = String.fromCodePoint(text.codePointAt(i));
      i += char.length;
      if (char !== escape) {
        if (encoding === 28) {
          for (const value of encoder.encode(char)) byte(value);
        } else if (char.codePointAt(0) <= 255) {
          byte(char.codePointAt(0));
        } else {
          throw new Error("Для Unicode в Data Matrix укажите ^CI28.");
        }
        continue;
      }
      const next = text[i++];
      if (next === escape) {
        byte(escape.charCodeAt(0));
      } else if (next === "1") {
        encoded += "^FNC1";
      } else if (next === "d" && /^\d{3}/.test(text.slice(i))) {
        byte(integer(text.slice(i, i + 3), 0, 0, 255));
        i += 3;
      } else if (next && /^[@A-Z\[\\\]^_]$/.test(next)) {
        byte(next.charCodeAt(0) - 64);
      } else {
        throw new Error("Неподдерживаемая управляющая последовательность Data Matrix: " + escape + (next ?? " в конце поля") + ".");
      }
    }
    return encoded;
  }

  function escapeCharacter(value) {
    // Common serialized ZPL doubles a literal backslash in the argument.
    const normalized = value === "\\\\" ? "\\" : value || "_";
    if ([...normalized].length !== 1 || normalized.charCodeAt(0) > 127) {
      throw new Error("Параметр g должен содержать один символ ASCII.");
    }
    return normalized;
  }

  function graphic(args) {
    const [encoding, total, count, row] = args;
    if (encoding !== "A") throw new Error("Поддерживается только ^GFA с несжатым ASCII hex.");
    const size = integer(count, 0, 1, 250_000);
    const rowBytes = integer(row, 0, 1, 1_024);
    const data = args.slice(4).join(",").replace(/\s/g, "");
    if (!size || !rowBytes || (total && integer(total, 0, 1, 250_000) !== size) ||
        size % rowBytes || data.length !== size * 2 || !/^[0-9a-f]+$/i.test(data)) {
      throw new Error("Проверьте количество байтов, ширину строки и шестнадцатеричные данные ^GFA.");
    }
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = parseInt(data.slice(i * 2, i * 2 + 2), 16);
    return {type: "raster", bytes, width: rowBytes * 8, height: size / rowBytes};
  }

  function newLabel(settings, token) {
    return {
      width: sizeInDots(settings.width, settings.dpi),
      height: sizeInDots(settings.height, settings.dpi),
      fields: [],
      line: token.line,
      homeX: 0, homeY: 0,
      rotation: "N", encoding: 0,
      bar: {width: 2, height: 10},
      font: {id: "A", height: 9, width: 5},
      inkStarted: false,
    };
  }

  function fieldMark(token, page) {
    const a = token.args;
    switch (token.code) {
      case "^GB": {
        const thickness = integer(a[2], 1, 1);
        const width = integer(a[0], thickness, thickness);
        const height = integer(a[1], thickness, thickness);
        return {type: "box", width, height, thickness, color: choice(a[3], "B", ["B", "W"]), radius: integer(a[4], 0, 0, 8)};
      }
      case "^GF":
        return graphic(a);
      case "^BX": {
        const quality = integer(a[2], 0, 0, 200);
        if (quality !== 200) throw new Error("Для ^BX поддерживается качество ECC 200.");
        const module = integer(a[1], 0, 0, maxDimension);
        return {
          type: "matrix", rotation: orientation(a[0], page.rotation), module,
          columns: integer(a[3], 0, 0, 144), rows: integer(a[4], 0, 0, 144),
          escape: escapeCharacter(a[6]), shape: choice(a[7], "1", ["1", "2"]),
          suggestedHeight: page.bar.height,
        };
      }
      case "^BQ":
        if (integer(a[1], 2, 1, 2) !== 2) throw new Error("Для ^BQ поддерживается модель 2.");
        return {
          type: "qr", rotation: orientation(a[0]), module: integer(a[2], 0, 1, 100),
          correction: choice(a[3], "", ["L", "M", "Q", "H"]),
          mask: integer(a[4], null, 0, 7),
        };
      case "^BC":
        if (choice(a[4], "N", ["Y", "N"]) === "Y") throw new Error("Расчёт дополнительной контрольной цифры UCC в ^BC пока не поддерживается.");
        return {
          type: "code128", rotation: orientation(a[0], page.rotation),
          module: page.bar.width, height: integer(a[1], page.bar.height, 1),
          caption: choice(a[2], "Y", ["Y", "N"]) === "Y",
          above: choice(a[3], "N", ["Y", "N"]) === "Y",
          mode: choice(a[5], "N", ["N", "A"]),
        };
      default:
        return null;
    }
  }

  function formatName(token) {
    const match = /^([A-Z]:)?([A-Z0-9_-]{1,8})(\.[A-Z0-9]{1,3})?$/i.exec(token.raw.trim());
    if (!match) throw new Error("Укажите имя формата, например E:ITEM.ZPL.");
    const [, drive = "R:", name, extension = ".ZPL"] = match;
    return (drive + name + extension).toUpperCase();
  }

  function fieldNumber(token) {
    const number = /^(\d{1,4})(?:\s*"[^"]*")?$/.exec(token.raw.trim());
    if (!number) throw new Error("Укажите номер поля ^FN от 0 до 9999.");
    return Number(number[1]);
  }

  function findAssignments(tokens, report) {
    const values = new Map();
    const assigned = new Set();
    for (let index = 0; index < tokens.length; index++) {
      const number = tokens[index];
      if (number.code !== "^FN") continue;
      const prefix = tokens[index - 1]?.code === "^FH" ? tokens[index - 1] : null;
      const suffix = tokens[index + 1]?.code === "^FH" ? tokens[index + 1] : null;
      const dataIndex = index + (suffix ? 2 : 1);
      const data = tokens[dataIndex];
      if (data?.code !== "^FD" || tokens[dataIndex + 1]?.code !== "^FS") continue;
      try {
        values.set(fieldNumber(number), {data, hex: suffix || prefix});
      } catch (error) {
        report(number, error.message);
      }
      for (let at = index - (prefix ? 1 : 0); at <= dataIndex + 1; at++) assigned.add(at);
      index = dataIndex + 1;
    }
    return {values, assigned};
  }

  function* populateFormat(format, values, recall, report) {
    for (let index = 0; index < format.length; index++) {
      const token = format[index];
      if (token.code !== "^FN") {
        yield token;
        continue;
      }
      let number;
      try {
        number = fieldNumber(token);
      } catch (error) {
        report(token, error.message);
        continue;
      }
      const next = format[index + 1];
      const hex = next?.code === "^FH" ? next : null;
      const defaultIndex = index + (hex ? 2 : 1);
      const hasDefault = format[defaultIndex]?.code === "^FD";
      const value = values.get(number);
      yield {...token, templateField: true};
      if (value) {
        if (value.hex || hex) yield value.hex || hex;
        yield value.data;
        index = hasDefault ? defaultIndex : defaultIndex - 1;
      } else if (!hasDefault) {
        report(recall, "Для поля ^FN" + number + " не переданы данные ^FD.");
      }
    }
  }

  function* expandSavedFormats(tokens, report) {
    const formats = new Map();
    let block = null;
    let expanded = 0;
    for (const token of tokens) {
      if (token.code === "^XA") {
        if (block) yield* block;
        block = [];
      }
      if (!block) {
        yield token;
        continue;
      }
      block.push(token);
      if (token.code !== "^XZ") continue;

      const definition = block.findIndex((command) => command.code === "^DF");
      if (definition !== -1) {
        const command = block[definition];
        try {
          const suffix = definition + (block[definition + 1].code === "^FS" ? 2 : 1);
          const body = block.slice(1, definition).concat(block.slice(suffix, -1));
          formats.set(formatName(command), body);
        } catch (error) {
          report(command, error.message);
        }
      } else if (block.some((command) => command.code === "^XF")) {
        const {values, assigned} = findAssignments(block, report);
        for (let index = 0; index < block.length; index++) {
          if (assigned.has(index)) continue;
          const command = block[index];
          if (command.code !== "^XF") {
            yield command;
            continue;
          }
          if (block[index + 1]?.code === "^FS") index++;
          try {
            const name = formatName(command);
            const body = formats.get(name);
            if (!body) throw new Error("Формат " + name + " не найден. Добавьте его определение ^DF в этот скрипт.");
            expanded += body.length;
            if (expanded > 100_000) throw new Error("Превышен лимит команд при разворачивании шаблонов.");
            if (body.some(({code}) => code === "^XF" || code === "^DF")) {
              throw new Error("Вложенные команды ^DF и ^XF пока не поддерживаются.");
            }
            yield* populateFormat(body, values, command, report);
          } catch (error) {
            report(command, error.message);
          }
        }
      } else {
        yield* block;
      }
      block = null;
    }
    if (block) yield* block;
  }

  function parse(source, settings, tokens = tokenize(source)) {
    const pages = [];
    const diagnostics = [];
    let page = null;
    let field = newField();
    const selectedMedia = settings.type || "continuous";
    let tracking = selectedMedia;
    let applyLengthToAll = false;
    let clipped = false;
    const report = (token, message) => {
      if (diagnostics.length < 200) diagnostics.push({line: token.line, start: token.start, code: token.code, message});
      else clipped = true;
    };

    function finishField(token) {
      const mark = field.mark;
      if ((mark || field.data !== null) && !(field.templateField && field.data === null)) {
        if (mark?.type === "matrix" || mark?.type === "qr" || mark?.type === "code128") {
          if (!field.data) report(token, "Для штрихкода требуется поле ^FD.");
        }
        page.fields.push({
          ...field, x: page.homeX + field.x, y: page.homeY + field.y,
          font: field.font || {...page.font, rotation: page.rotation},
          encoding: page.encoding, line: field.token?.line ?? token.line,
          start: field.token?.start ?? token.start, code: field.token?.code ?? token.code,
        });
      }
      page.inkStarted = true;
      field = newField();
    }

    const commands = tokens.some(({code}) => code === "^DF" || code === "^XF")
      ? expandSavedFormats(tokens, report)
      : tokens;
    for (const token of commands) {
      const {code, args: a} = token;
      try {
        if (code === "^XA") {
          if (page) report(token, "Предыдущий формат открыт без ^XZ.");
          page = newLabel(settings, token);
          field = newField();
          continue;
        }
        if (!page) {
          report(token, "Команда вне формата ^XA … ^XZ.");
          continue;
        }
        switch (code) {
          case "^XZ":
            if (field.data !== null || field.mark) report(token, "Поле перед ^XZ должно завершаться ^FS.");
            if (page.lengthRule && (tracking === "continuous" || page.lengthRule.all)) {
              page.height = page.lengthRule.dots;
            }
            if (page.width > maxDimension || page.height > maxDimension || page.width * page.height > maxPixels) {
              report(token, "Полотно превышает допустимый размер предпросмотра.");
            } else {
              pages.push(page);
            }
            page = null;
            if (pages.length >= maxLabels) {
              if (token !== tokens.at(-1)) report(token, "В предпросмотре доступны первые " + maxLabels + " форматов.");
              return {pages, diagnostics, clipped};
            }
            break;
          case "^PW":
          case "^LL":
            if (page.inkStarted) {
              report(token, "Для этого формата укажите размер до первого ^FS.");
              break;
            }
            if (code === "^PW") page.width = integer(a[0], page.width, 1, 32_000);
            else {
              const dots = integer(a[0], page.lengthRule?.dots ?? page.height, 1, 32_000);
              const apply = choice(a[1]?.toUpperCase(), applyLengthToAll ? "Y" : "N", ["N", "Y"]);
              applyLengthToAll = apply === "Y";
              page.lengthRule = {dots, all: applyLengthToAll};
            }
            break;
          case "^MN": {
            const mode = choice(a[0], "", ["N", "Y", "W", "M", "A"]);
            if (!mode) break;
            tracking = {N: "continuous", Y: "gap", W: "gap", M: "mark", A: selectedMedia}[mode];
            if (tracking !== selectedMedia) report(token, "Режим ^MN отличается от типа носителя в предпросмотре.");
            if (a[1] && Number(a[1]) !== 0) report(token, "Предпросмотр применяет нулевое смещение метки.");
            break;
          }
          case "^LH": {
            const x = integer(a[0], 0, 0, 32_000);
            const y = integer(a[1], 0, 0, 32_000);
            page.homeX = x;
            page.homeY = y;
            break;
          }
          case "^FO":
          case "^FT": {
            if (a[2] && a[2] !== "0") throw new Error("Для предпросмотра поддерживается левое выравнивание.");
            if (code === "^FT" && (!a[0] || !a[1])) throw new Error("Для ^FT введите обе координаты.");
            const x = integer(a[0], 0, 0, 32_000);
            const y = integer(a[1], 0, 0, 32_000);
            field.x = x;
            field.y = y;
            field.baseline = code === "^FT";
            break;
          }
          case "^FW":
            page.rotation = orientation(a[0]);
            break;
          case "^CF": {
            const id = choice(a[0], "A", ["A", "0"]);
            const height = integer(a[1], page.font.height, 0) || page.font.height;
            const width = integer(a[2], page.font.width, 0) || page.font.width;
            page.font = {id, height, width};
            break;
          }
          case "^CI": {
            const encoding = integer(a[0], 0, 0, 255);
            if (![0, 27, 28].includes(encoding) || a.length > 1) throw new Error("Поддерживаются ^CI0, ^CI27 и ^CI28 без переназначения символов.");
            page.encoding = encoding;
            break;
          }
          case "^BY": {
            const width = integer(a[0], page.bar.width, 1, 10);
            const height = integer(a[2], page.bar.height, 1);
            page.bar = {width, height};
            break;
          }
          case "^FX":
            break;
          case "^FH":
            field.hex = a[0] || "_";
            if (field.hex.length !== 1) {
              field.hex = null;
              throw new Error("У ^FH должен быть один символ-индикатор.");
            }
            break;
          case "^FN":
            fieldNumber(token);
            field.templateField = Boolean(token.templateField);
            break;
          case "^FD":
            field.data = readData(token.raw, field.hex, page.encoding);
            if (field.templateField || !field.token) field.token = token;
            break;
          case "^FS":
            finishField(token);
            break;
          default:
            if (code === "^A0" || code === "^AA") {
              const height = integer(a[1], page.font.height, 0) || page.font.height;
              field.font = {id: code[2], rotation: orientation(a[0], page.rotation), height,
                width: integer(a[2], 0, 0) || (a[1] ? height : page.font.width)};
            } else {
              const mark = fieldMark(token, page);
              if (!mark) throw new Error("Команда пока не поддерживается в предпросмотре.");
              field.mark = mark;
              field.token = token;
            }
        }
      } catch (error) {
        // A failed field command cannot fall back to ordinary text.
        if (["^GF", "^GB", "^BX", "^BQ", "^BC"].includes(code)) field.mark = {type: "invalid"};
        report(token, error.message);
      }
    }
    if (page) report(tokens.at(-1), "Открытый формат должен завершаться ^XZ.");
    if (!tokens.length && source.trim()) report({line: 1, start: 0, code: ""}, "Ожидается формат ^XA … ^XZ.");
    return {pages, diagnostics, clipped};
  }

  function matrixOptions(mark, field) {
    if (mark.type === "matrix") {
      const text = dataMatrixText(field.data, mark.escape, field.encoding);
      return {
        bcid: "datamatrix", text, parse: true, parsefnc: true, binarytext: true,
        format: mark.shape === "2" ? "rectangle" : "square",
        ...(mark.rows ? {rows: mark.rows} : {}),
        ...(mark.columns ? {columns: mark.columns} : {}),
      };
    }
    const match = /^([LMQH])A,([\s\S]+)$/.exec(field.data);
    if (!match) throw new Error("Для QR используйте автоматический ввод, например ^FDMA,DATA^FS.");
    return {
      bcid: "qrcode", text: match[2], eclevel: mark.correction || match[1],
      ...(mark.mask === null ? {} : {mask: mark.mask + 1}),
    };
  }

  function barcodePixels(context, mark, field, dpi) {
    const barcode = globalThis.bwipjs;
    if (!barcode) throw new Error("Локальная библиотека штрихкодов не загрузилась.");
    if (field.data.length > 3072) throw new Error("Поле штрихкода превышает 3072 символа.");
    if (mark.type === "code128") {
      let text = field.data;
      if (text.startsWith(">;") && /^(?:\d\d)+$/.test(text.slice(2))) text = text.slice(2);
      text = text.replace(/>0/g, "\u0000");
      if (text.includes(">")) throw new Error("Управляющие коды Code 128 этого поля пока не поддерживаются.");
      text = text.replace(/\u0000/g, ">");
      if (/[^\x00-\x7f]/.test(text)) throw new Error("Для Code 128 требуется набор ASCII.");
      const [raw] = barcode.raw({bcid: "code128", text, binarytext: true});
      const width = raw.sbs.reduce((sum, run) => sum + run, 0) * mark.module;
      const fontSize = Math.max(10, mark.module * 4);
      const captionHeight = mark.caption ? fontSize + 3 : 0;
      const height = mark.height + captionHeight;
      return {width, height, paint() {
        let x = 0;
        const barTop = mark.above ? captionHeight : 0;
        raw.sbs.forEach((run, i) => {
          const w = run * mark.module;
          if (i % 2 === 0) context.fillRect(x, barTop, w, mark.height);
          x += w;
        });
        if (mark.caption) {
          context.font = fontSize + "px monospace";
          context.textAlign = "center";
          context.textBaseline = "top";
          context.fillText(text, width / 2, mark.above ? 0 : mark.height + 3);
        }
      }};
    }
    const [raw] = barcode.raw(matrixOptions(mark, field));
    const moduleSize = mark.module || (mark.type === "matrix"
      ? Math.max(1, Math.round(mark.suggestedHeight / raw.pixy))
      : Math.max(1, Math.round(dpi / 100)));
    const width = raw.pixx * moduleSize;
    const height = raw.pixy * moduleSize;
    return {width, height, paint() {
      for (let row = 0; row < raw.pixy; row++) {
        for (let col = 0; col < raw.pixx; col++) {
          if (raw.pixs[row * raw.pixx + col]) context.fillRect(col * moduleSize, row * moduleSize, moduleSize, moduleSize);
        }
      }
    }};
  }

  function place(context, field, width, height, rotation, paint) {
    const angle = rotations[rotation || "N"];
    const rotatedHeight = angle === 90 || angle === 270 ? width : height;
    context.translate(field.x, field.y - (field.baseline ? rotatedHeight : 0));
    if (angle === 90) context.translate(height, 0);
    if (angle === 180) context.translate(width, height);
    if (angle === 270) context.translate(0, width);
    context.rotate(angle * Math.PI / 180);
    paint();
  }

  function paintField(context, field, dpi) {
    const mark = field.mark;
    if (!mark) {
      if (!field.data) return;
      const font = field.font;
      context.font = font.height + "px " + (font.id === "A" ? "monospace" : "Arial, sans-serif");
      const scale = font.width / font.height;
      const width = context.measureText(field.data).width * scale;
      place(context, field, width, font.height, font.rotation, () => {
        context.textBaseline = field.baseline ? "alphabetic" : "top";
        context.scale(scale, 1);
        context.fillText(field.data, 0, field.baseline ? font.height : 0);
      });
      return;
    }
    if (mark.type === "invalid") return;
    if (mark.type === "box") {
      const {width, height, thickness, radius} = mark;
      if (mark.color === "W") context.globalCompositeOperation = "destination-out";
      place(context, field, width, height, "N", () => {
        const corner = Math.min(width, height) * radius / 16;
        context.beginPath();
        if (width <= thickness * 2 || height <= thickness * 2) {
          context.roundRect(0, 0, width, height, corner);
          context.fill();
        } else {
          context.lineWidth = thickness;
          context.roundRect(thickness / 2, thickness / 2, width - thickness, height - thickness, Math.max(0, corner - thickness / 2));
          context.stroke();
        }
      });
      return;
    }
    if (mark.type === "raster") {
      place(context, field, mark.width, mark.height, "N", () => {
        for (let i = 0; i < mark.bytes.length; i++) {
          const x = (i * 8) % mark.width;
          const y = Math.floor(i * 8 / mark.width);
          for (let bit = 0; bit < 8; bit++) {
            if (mark.bytes[i] & (128 >> bit)) context.fillRect(x + bit, y, 1, 1);
          }
        }
      });
      return;
    }
    if (!field.data) return;
    const {width, height, paint} = barcodePixels(context, mark, field, dpi);
    place(context, field, width, height, mark.rotation, paint);
  }

  function render(canvas, page, dpi) {
    const diagnostics = [];
    canvas.width = page?.width || 1;
    canvas.height = page?.height || 1;
    if (!page) return diagnostics;
    const context = canvas.getContext("2d");
    context.fillStyle = context.strokeStyle = "#161720";
    for (const field of page.fields) {
      context.save();
      try {
        paintField(context, field, dpi);
      } catch (error) {
        if (diagnostics.length < 200) diagnostics.push({line: field.line, start: field.start, code: field.code, message: error.message});
      } finally {
        context.restore();
      }
    }
    return diagnostics;
  }

  function controlFields(tokens) {
    const fields = new Map();
    function scan(commands) {
      let escape = null, hex = null;
      for (const token of commands) {
        if (["^XA", "^XZ", "^FS"].includes(token.code)) escape = hex = null;
        if (token.code === "^BX") {
          try { escape = escapeCharacter(token.args[6]); }
          catch { escape = null; }
        }
        if (token.code === "^FH") hex = token.args[0] || "_";
        if (token.code === "^FD") fields.set(token.start, {from: token.start + 3, to: token.end, escape, hex});
      }
    }
    scan(tokens);
    if (tokens.some(t => t.code === "^XF")) scan(expandSavedFormats(tokens, () => {}));
    return [...fields.values()];
  }

  function controlRanges(source, fields) {
    const ranges = [];
    for (const {from, to, escape, hex} of fields) {
      const read = i => {
        if (hex && source[i] === hex && /^[\da-f]{2}$/i.test(source.slice(i+1, i+3))) {
          return [String.fromCharCode(parseInt(source.slice(i+1, i+3), 16)), i+3];
        }
        return [source[i], i+1];
      };
      for (let i = from; i < to;) {
        const start = i;
        let [ch, end] = read(i);
        i = end;
        let name;
        if (escape && source.startsWith("\\<FNC1>", start)) { name = "FNC1"; i = start + 7; }
        else if (escape && source.startsWith("\\<GS>", start)) { name = "GS"; i = start + 5; }
        else if (ch === "\x1d") name = "GS";
        else if (ch === escape && i < to) {
          const [next, after] = read(i);
          if (next === escape) i = after;
          else if (next === "1") { name = "FNC1"; i = after; }
          else if (next === "]") { name = "GS"; i = after; }
          else if (source.startsWith("d029", i)) { name = "GS"; i += 4; }
        }
        if (name) ranges.push({from: start, to: i, name});
      }
    }
    return ranges;
  }

  return {tokenize, parse, controlFields, controlRanges, render, sizeInDots, mediaGeometry, escapeCharacter};
})();
