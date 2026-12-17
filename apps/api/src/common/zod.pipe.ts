import { BadRequestException, PipeTransform } from "@nestjs/common";
import { z } from "zod";
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}
  transform(value: unknown): T {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      const { fieldErrors, formErrors } = z.flattenError(
        parsed.error,
        () => "Invalid value.",
      );
      throw new BadRequestException({
        fields: {
          ...fieldErrors,
          ...(formErrors.length ? { _form: formErrors } : {}),
        },
      });
    }
    return parsed.data;
  }
}
