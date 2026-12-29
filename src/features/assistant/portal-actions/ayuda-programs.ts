// Server-only. Finds the ayuda program the user named, so the model doesn't have to look up its id first.
import { getAyudaPrograms, type AyudaProgramWithCounts } from "@/actions/ayuda";
import { normalizeName } from "@/lib/normalization";

export const PROGRAM_DESCRIPTION = 'The ayuda program\'s name, or some words from it, e.g. "bigas senior".';

// Accepts an id too, since the actions' results give it.
export async function findAyudaProgram(nameOrId: string): Promise<{ error: string } | AyudaProgramWithCounts> {
  const programs = await getAyudaPrograms();
  const name = normalizeName(nameOrId);
  const words = name.split(" ").filter(Boolean);

  const exact = programs.filter((program) => String(program.id) === name || normalizeName(program.name) === name);
  const matches =
    exact.length > 0
      ? exact
      : programs.filter((program) => words.length > 0 && words.every((word) => normalizeName(program.name).includes(word)));
  if (matches.length === 1) return matches[0];

  const list = (matches.length > 1 ? matches : programs)
    .slice(0, 10)
    .map((program) => `"${program.name}" (${program.status}, id ${program.id})`)
    .join(", ");
  if (!list) return { error: "There are no ayuda programs yet." };
  return {
    error:
      matches.length > 1
        ? `Several programs match "${nameOrId}": ${list}. Ask which one they mean.`
        : `No program matches "${nameOrId}". The programs are: ${list}. Use the one they clearly mean, or ask.`,
  };
}
