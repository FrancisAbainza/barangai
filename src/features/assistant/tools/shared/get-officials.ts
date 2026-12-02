import { tool } from "ai";
import z from "zod";
import { getOfficials as fetchOfficials } from "@/actions/officials";

export const getOfficialsTool = tool({
  description: "Retrieve the current public list of Barangay Maduya or Sangguniang Kabataan officials and their positions.",
  inputSchema: z.object({ section: z.enum(["barangay", "sk", "both"]) }),
  execute: async ({ section }) => {
    if (section === "both") {
      const [barangay, sk] = await Promise.all([fetchOfficials("barangay"), fetchOfficials("sk")]);
      return { barangay: format(barangay), sk: format(sk) };
    }
    return format(await fetchOfficials(section));
  },
});

function format(officials: Awaited<ReturnType<typeof fetchOfficials>>) {
  return officials.map(({ name, position }) => ({ name, position }));
}
