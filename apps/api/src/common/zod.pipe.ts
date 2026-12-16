import { BadRequestException, PipeTransform } from "@nestjs/common";
import { z } from "zod";
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}
  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success)
      throw new BadRequestException({
        fields: z.flattenError(parsed.error).fieldErrors,
      });
    return parsed.data;
  }
}
