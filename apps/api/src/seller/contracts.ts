import { z } from "zod";
import { Body, Param, Query, applyDecorators } from "@nestjs/common";
import { ApiBody, ApiQuery } from "@nestjs/swagger";
export function DocumentQuery(schema: z.ZodType): MethodDecorator {
  const query = z.toJSONSchema(schema, { target: "openapi-3.0", io: "input" });
  return applyDecorators(
    ...Object.entries(query.properties ?? {}).map(([name, field]) =>
      ApiQuery({
        name,
        required: query.required?.includes(name) ?? false,
        schema: field as Record<string, unknown>,
      }),
    ),
  );
}
import { ZodPipe } from "../common/zod.pipe";
export const Input = (schema: z.ZodType) => Body(new ZodPipe(schema));
export const Id = () => Param("id", new ZodPipe(z.uuid()));
export const DocumentBody = (schema: z.ZodType) =>
  ApiBody({
    schema: z.toJSONSchema(schema, {
      target: "openapi-3.0",
      io: "input",
    }) as Record<string, unknown>,
  });
export const page = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
export type Page = z.infer<typeof page>;
export const Paging = () => Query(new ZodPipe(page));
const label = z.string().trim().min(1).max(160);
const content = z.string().trim().max(4000);
export const draft = z.strictObject({
  id: z.uuid(),
  storeId: z.uuid(),
  name: label,
  description: content.optional(),
  alt: z.string().trim().max(500).optional(),
});
export const revision = z.strictObject({ revision: z.int().positive() });
export const edit = draft
  .pick({ name: true, description: true, alt: true })
  .partial()
  .extend(revision.shape)
  .refine((v) => Object.keys(v).length > 1);
export const invitation = z.strictObject({
  draftId: z.uuid(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  permission: z.enum(["view", "edit"]),
  days: z.int().min(1).max(365),
});
export const accept = z.strictObject({
  token: z.string().regex(/^[a-f0-9]{64}$/),
});
export const revoke = z.strictObject({
  reason: z.string().trim().min(1).max(300).optional(),
});
export const preference = z.strictObject({ simple: z.boolean() });
export const ticket = z.strictObject({
  id: z.uuid(),
  storeId: z.uuid(),
  category: label,
  description: content.min(1),
});
export const reply = z.strictObject({ id: z.uuid(), message: content.min(1) });
export const response = reply.extend({
  status: z.enum(["answered", "closed"]),
});
