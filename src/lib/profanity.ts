// The words censored in the forms, without a model since the list is free and instant. Whole words
// only, so "puta" doesn't match "disputa". A space also matches no space ("putangina"). The prefixes
// and endings below are matched too, so "bobo" covers "ambobo", "napakabobo" and "bobong".
// Leave out words with an ordinary meaning, or list the insult as a phrase: "asong ulol" is a rabid
// dog, "leche flan" is a dessert and "pokpok" is also hammering. Body parts are left out too, since
// residents need them to report harassment.
const PROFANITIES = [
  // Filipino: "puta" and "ina"
  "puta", "pota", "shuta", "putang ina", "putang ena", "potang ina", "potang ena", "ptang ina", "putangna",
  "ptangna", "ptngina", "ptngna", "pktngina", "putaena", "potaena", "taena", "tang ina", "tang ena", "tangna", "tngina",
  "tngna", "king ina", "kingna", "kngina", "kinang ina", "puking ina", "pukinang ina", "bwakanang ina", "inamo",
  "pucha", "putcha", "putek", "putris", "putragis", "putrages",
  // Filipino: insults
  "gago", "gagu", "ogag", "ginago", "ginagago", "gaguhan", "gagohan", "gaguhin", "kagaguhan", "kagagohan", "gaga ka",
  "bobo", "obob", "kabobohan", "tanga", "tnga", "katangahan", "tangahan", "tarantado", "tarantada", "trantado",
  "tinarantado", "katarantaduhan", "inutil", "inotil", "ungas", "engot", "enggot", "gunggong", "hunghang", "hangal",
  "estupido", "estupida", "istupido", "siraulo", "sira ulo ka", "kupal", "hinayupak", "hayupak", "hampaslupa",
  "ulol ka", "ulol kayo", "ulol mo", "ulul ka", "olol ka", "olol mo", "hayop ka", "hayop kayo", "hayup ka", "hayup kayo",
  "animal ka", "demonyo ka", "hudas ka", "peste ka", "bugok ka", "abnoy ka", "malandi ka", "pokpok ka", "walanghiya ka",
  // Filipino: curses and vulgar words
  "punyeta", "puñeta", "nyeta", "punyemas", "punyetera", "bwisit", "buwisit", "bwiset", "letse", "lecheng", "leche ka",
  "leche kayo", "lintek", "lintik ka", "pakyu", "pakyo", "fakyu", "pakshet", "pakshit", "paksyet", "pakingshet",
  "shet", "syet", "hindot", "hindutan", "kantot", "kinantot", "kantutan", "kantotan", "iyutan", "jakol", "salsal",
  "burikat",
  // Bisaya and Ilocano
  "yawa", "pisti", "giatay", "buang ka", "ukinam", "ukininam", "ukinnam", "okinam", "okininam",
  // Typed the way they sound. "pak", "paking" (packing), "faking" and "pack you" are left out.
  "fak", "fack", "feck", "fakin", "phuk", "phak", "fuc", "fak yu", "fak you", "fakyew", "pak yu", "pak you", "pakyew",
  "packyu", "packyou", "da pak", "wat da pak", "wata pak", "watta pak", "whata pak", "whatta pak", "wat de pak", "wat di pak",
  "watha pak", "wada pak", "wat the pak", "what da pak", "what the pak", "wadda pak",
  "mada paka", "mada faka", "mada paker", "mada faker", "mader paker", "mader faker",
  "mother paker", "mother faker", "muda faka", "mothafucka", "muthafuka", "sanamabits", "sanamabitch", "sanababits",
  "syit", "siyet", "shiet", "sheyt", "bulshit", "bulshet", "bolshet", "bulsyet", "bullsyet", "bulsit",
  "holyshit", "holyshet", "holishet", "bich", "betch", "ashol", "ashole", "asshol", "dikhed", "niga", "niggah",
  "bastardo", "bastarda", "potek", "petengene", "petengena", "pitingini", "tengena", "tengene", "tanginis",
  "tanginamers", "phuta", "putah", "potah", "anak ng puta", "anak ng pota", "yudiputa", "hudiputa", "hijodeputa",
  "inanyo", "gagi", "gaqo", "bobu", "bovo", "vobo", "tange", "tangengot", "shunga", "shonga", "siraolo", "seraulo",
  "letche", "ponyeta", "puneta", "bwesit", "bweset", "buwiset", "buysit", "hendot", "kantut", "kantutin", "kantotin",
  "ulowl", "olowl",
  // English
  "fuck", "fck", "fuk", "fuq", "phuck", "fucked", "fucker", "fucking", "fuckin", "fcked", "fcker", "fcking", "fckin",
  "fuking", "fking", "fkn", "fuckface", "fuckboy", "fuckoff", "fuckup", "dafuq", "dumbfuck", "clusterfuck", "motherfuck",
  "motherfucker", "motherfucking", "motherfcker", "muthafucka", "mofo",
  "shit", "sht", "shyt", "shite", "shitty", "shitting", "shithead", "shithole", "shitface", "shitload", "dipshit",
  "dumbshit", "horseshit", "bullshit", "bullsht", "bullshet", "bullshitting",
  "bitch", "btch", "biatch", "bitches", "bitchy", "bitching", "sonofabitch",
  "asshole", "ass hole", "arsehole", "asshat", "dumbass", "jackass", "smartass", "dickhead", "cocksucker",
  "bastard", "cunt", "twat", "wanker", "bollocks", "slut", "slutty", "whore", "skank", "blowjob", "handjob", "jerkoff",
  "nigger", "nigga", "faggot", "fag", "retard", "retarded", "idiot", "moron", "imbecile", "stupid", "goddamn", "goddammit",
  "wtf", "stfu", "gtfo", "lmfao", "kys",
];

// Attached to a word without a space, as in "ambobo", "nakakagago" and "watdafak".
const PREFIXES = [
  "ang", "am", "an", "ay", "ka", "napaka", "pinaka", "nakaka", "mga", "mukhang",
  "oh", "holy", "da", "the", "wata", "watta", "watda", "watde", "watdi", "watha", "wathe", "watthe", "wada", "wadda",
  "whata", "whatta", "whatda", "whatha", "whatthe",
];

// Up to two of these, as in "gagong", "gagokaba" and "putanginamoka".
const ENDINGS = [
  "ng", "s", "mo", "mong", "nyo", "niyo", "ka", "kang", "ba", "bang", "na", "kayo", "kayong", "ako", "tayo", "siya", "sya",
  "sila", "to", "ito", "yan", "yang", "iyan", "yun", "naman", "talaga", "pala", "lang",
];

// Ordinary words that a repeated letter or an ending would match, as "sheet" does "shet".
const ORDINARY_WORDS = [
  "sheet", "sheets", "booboo", "booboos", "gaging", "gagging", "letches", "potato", "potatos", "potass",
];

// Characters typed in place of a letter.
const LOOKALIKES: Record<string, string> = { a: "a@4", e: "e3", i: "i1!", o: "o0", u: "uv", s: "s$5" };

// Each letter can be repeated ("gagooo"), but a double one has to be typed at least twice. One
// asterisk can stand for a vowel, as in "f*ck". The limit of 20 keeps long runs of symbols fast.
function toLetterPattern(run: string): string {
  const letters = `[${LOOKALIKES[run[0]] ?? run[0]}]{${run.length},20}`;
  return "aeiou".includes(run[0]) ? `(?:${letters}|\\*)` : letters;
}

function toPattern(profanity: string): string {
  return profanity
    .split(" ")
    .map((word) => (word.match(/(.)\1*/g) ?? []).map(toLetterPattern).join("[._-]*"))
    .join("[\\s._-]*");
}

// Longest first, so "putang ina" is masked whole instead of as "putang" alone.
const PATTERNS = [...PROFANITIES].sort((a, b) => b.length - a.length).map(toPattern);

// A match can't start in the middle of a word or with a symbol other than "$", which also keeps a long
// run of symbols from being scanned again from each one.
const PROFANITY_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}$])(?=[\\p{L}\\p{N}$])(?!(?:${ORDINARY_WORDS.join("|")})(?![\\p{L}\\p{N}]))(?:${PREFIXES.join("|")})?(?:${PATTERNS.join("|")})(?:${ENDINGS.join("|")}){0,2}(?![\\p{L}\\p{N}])`,
  "giu"
);

// Replaces swear words with asterisks after their first letter: "p***** i** mo". The length stays the
// same, so a form's length limits still hold.
export function censorProfanity(text: string): string {
  return text.replace(PROFANITY_REGEX, (match) =>
    match.replace(/\S+/g, (word) => word[0] + "*".repeat(word.length - 1))
  );
}

// Censors the given fields of a form's values. Fields that are missing or aren't text are left alone.
export function censorFields<T extends object>(data: T, fields: (keyof T)[]): T {
  const censored = { ...data };
  for (const field of fields) {
    const value = censored[field];
    if (typeof value === "string") censored[field] = censorProfanity(value) as typeof value;
  }
  return censored;
}
