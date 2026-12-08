import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(12, "La contraseña debe tener al menos 12 caracteres.")
  .regex(/[A-Za-z]/, "La contraseña debe incluir una letra.")
  .regex(/[0-9]/, "La contraseña debe incluir un número.");

export const emailSchema = z
  .string()
  .trim()
  .email("Ingrese un correo válido.")
  .max(160)
  .transform((value) => value.toLowerCase());

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Ingrese la contraseña."),
});

export const forgotSchema = z.object({
  email: emailSchema,
});

export const resetSchema = z.object({
  token: z.string().min(20, "El enlace de restablecimiento no es válido."),
  password: passwordSchema,
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(3, "Ingrese el nombre completo.").max(160),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Ingrese la contraseña actual."),
  newPassword: passwordSchema,
});

export const organizationSchema = z.object({
  legalName: z.string().trim().min(3, "Ingrese la razón social.").max(180),
  tradeName: z.string().trim().max(180).optional().or(z.literal("")),
  representativeName: z.string().trim().max(180).optional().or(z.literal("")),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "El identificador solo admite minúsculas, números y guiones."),
});

export const organizationUpdateSchema = z.object({
  legalName: z.string().trim().min(3).max(180),
  tradeName: z.string().trim().max(180).optional().or(z.literal("")),
  representativeName: z.string().trim().max(180).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export const branchSchema = z.object({
  organizationId: z.string().min(1).optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/, "El código admite letras, números y guiones."),
  name: z.string().trim().min(2, "Ingrese el nombre de la sucursal.").max(120),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
});

export const branchUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().max(240).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export const userCreateSchema = z.object({
  fullName: z.string().trim().min(3).max(160),
  email: emailSchema,
  password: passwordSchema,
  realm: z.enum(["PLATFORM", "ORGANIZATION", "CLIENT"]),
  organizationId: z.string().min(1).optional().or(z.literal("")),
  branchId: z.string().min(1).optional().or(z.literal("")),
  roleId: z.string().min(1, "Seleccione un rol."),
});

export const userUpdateSchema = z.object({
  fullName: z.string().trim().min(3).max(160).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED", "DISABLED"]).optional(),
  branchId: z.string().min(1).nullable().optional(),
  roleId: z.string().min(1).optional(),
});

export const rolePermissionsSchema = z.object({
  permissionCodes: z.array(z.string().min(3)).max(80),
});

export function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}
