import { z } from "zod";

export const mediaParamsSchema = z.object({ file: z.string() });
