import { parse } from "csv-parse/browser/esm/sync";
import { cents, add, type Movement } from "./domain";
export function readStatement(input: string): Movement[] {
  if (input.length > 2000000 || /<!DOCTYPE|<!ENTITY/i.test(input))
    throw Error("Arquivo inválido ou maior que 2 MB.");
  let data: string[][];
  if (/<OFX>/i.test(input)) {
    data = input
      .split(/<STMTTRN>/i)
      .slice(1)
      .map((block) => {
        const field = (k: string) =>
          block
            .match(new RegExp("<" + k + ">([^<\\r\\n]*)", "i"))?.[1]
            ?.trim() || "";
        const raw = field("TRNAMT");
        if (!/^[+-]?\d+([.,]\d{1,2})?$/.test(raw))
          throw Error("Valor OFX inválido.");
        return [
          field("FITID"),
          field("DTPOSTED")
            .slice(0, 8)
            .replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3"),
          field("MEMO") || field("NAME"),
          raw.replace(".", ","),
        ];
      });
  } else {
    data = parse(input, {
      delimiter: ";",
      bom: true,
      trim: true,
      skip_empty_lines: true,
    });
    if (data.shift()?.join(";").toLowerCase() !== "id;data;nome;valor")
      throw Error("Use o cabeçalho id;data;nome;valor.");
  }
  if (!data.length || data.length > 5000)
    throw Error("Informe de 1 a 5.000 linhas.");
  return data.map(([id, date, name, raw], i) => {
    date = date?.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$2-$1");
    if (
      !id ||
      !name ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      add(date, 0) !== date
    )
      throw Error("Registro inválido na posição " + (i + 1));
    return { id, date, name, value: cents(raw) };
  });
}
