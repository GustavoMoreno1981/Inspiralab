import type { EmployeeInput, ImportRowError } from "@/lib/friendlink/types";

const HEADER_ALIASES: Record<string, keyof EmployeeInput> = {
  nombre: "firstName",
  name: "firstName",
  first_name: "firstName",
  apellido: "lastName",
  apellidos: "lastName",
  last_name: "lastName",
  fecha_inicio: "startedOn",
  fecha_de_inicio: "startedOn",
  inicio: "startedOn",
  fecha_en_que_inicio: "startedOn",
  fecha_en_que_inicio_en_la_compania: "startedOn",
  start_date: "startedOn",
  fecha_cumpleanos: "birthday",
  cumpleanos: "birthday",
  fecha_de_cumpleanos: "birthday",
  birthday: "birthday",
  fecha_nacimiento: "birthday",
  telefono: "phone",
  celular: "phone",
  phone: "phone",
  email: "email",
  correo: "email",
  correo_electronico: "email",
  mail: "email",
  nacionalidad: "nationality",
  nationality: "nationality",
};

export function friendlinkCsvTemplate() {
  return "nombre,apellido,fecha_inicio,fecha_cumpleanos,telefono,email,nacionalidad\n";
}

export function parseEmployeeCsv(raw: string): {
  employees: EmployeeInput[];
  errors: ImportRowError[];
} {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!text) {
    return { employees: [], errors: [{ row: 1, message: "El archivo está vacío." }] };
  }

  const lines = text.split("\n").filter((line) => line.trim());
  const delimiter = detectDelimiter(lines[0] || "");
  const headerCells = splitCsvLine(lines[0] || "", delimiter).map(normalizeHeader);
  const columns = headerCells.map((cell) => HEADER_ALIASES[cell] || null);

  if (!columns.includes("firstName") || !columns.includes("lastName") || !columns.includes("startedOn") || !columns.includes("birthday")) {
    return {
      employees: [],
      errors: [
        {
          row: 1,
          message:
            "La primera fila debe incluir nombre, apellido, fecha_inicio y fecha_cumpleanos. Teléfono, correo y nacionalidad pueden ir vacíos.",
        },
      ],
    };
  }

  const employees: EmployeeInput[] = [];
  const errors: ImportRowError[] = [];

  lines.slice(1).forEach((line, index) => {
    const row = index + 2;
    const cells = splitCsvLine(line, delimiter);
    if (cells.every((cell) => !cell.trim())) return;

    const draft: Partial<EmployeeInput> = {};
    columns.forEach((field, cellIndex) => {
      if (!field) return;
      draft[field] = cells[cellIndex]?.trim() || "";
    });

    const startedOn = parseDate(draft.startedOn || "");
    const birthday = parseDate(draft.birthday || "");
    const phone = (draft.phone || "").trim();
    const email = (draft.email || "").trim();
    const nationality = (draft.nationality || "").trim();
    const firstName = (draft.firstName || "").trim();
    const lastName = (draft.lastName || "").trim();

    if (!firstName || !lastName) {
      errors.push({ row, message: "Faltan el nombre o el apellido." });
      return;
    }
    if (!startedOn) {
      errors.push({ row, message: "La fecha de inicio no es válida. Usa AAAA-MM-DD o DD/MM/AAAA." });
      return;
    }
    if (!birthday) {
      errors.push({ row, message: "La fecha de cumpleaños no es válida. Usa AAAA-MM-DD o DD/MM/AAAA." });
      return;
    }
    if (email && !isEmail(email)) {
      errors.push({ row, message: "El correo no es válido." });
      return;
    }
    if (phone && !isPhone(phone)) {
      errors.push({ row, message: "El teléfono no es válido." });
      return;
    }

    employees.push({
      firstName,
      lastName,
      startedOn,
      birthday,
      phone,
      email,
      nationality,
    });
  });

  if (!employees.length && !errors.length) {
    errors.push({ row: 2, message: "El archivo no tiene empleados." });
  }

  return { employees, errors };
}

function detectDelimiter(header: string) {
  const counts = [
    { delimiter: ";", count: splitCsvLine(header, ";").length },
    { delimiter: "\t", count: splitCsvLine(header, "\t").length },
    { delimiter: ",", count: splitCsvLine(header, ",").length },
  ];
  counts.sort((a, b) => b.count - a.count);
  return counts[0]?.delimiter || ",";
}

function normalizeHeader(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function splitCsvLine(line: string, delimiter: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }

  cells.push(current.trim());
  return cells;
}

export function parseDate(value: string) {
  const trimmed = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const local = /^(\d{1,2})[/.|-](\d{1,2})[/.|-](\d{4})$/.exec(trimmed);
  const year = iso ? Number(iso[1]) : local ? Number(local[3]) : 0;
  const month = iso ? Number(iso[2]) : local ? Number(local[2]) : 0;
  const day = iso ? Number(iso[3]) : local ? Number(local[1]) : 0;
  if (!year) return "";
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return "";
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 120;
}

export function isPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^[+0-9()\-\s.]+$/.test(value);
}
