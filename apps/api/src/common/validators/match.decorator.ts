import { registerDecorator, ValidationArguments, ValidationOptions } from "class-validator";

/**
 * Declarative cross-field equality check (AUTH V1) — used by
 * RegisterDto.confirmPassword and ResetPasswordDto.confirmPassword so the
 * "passwords must match" rule is enforced by the same ValidationPipe every
 * other DTO already goes through, rather than a hand-rolled check in the
 * service layer.
 */
export function Match(property: string, validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: "match",
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [property],
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const [relatedProperty] = args.constraints;
          const relatedValue = (args.object as Record<string, unknown>)[relatedProperty];
          return value === relatedValue;
        },
      },
    });
  };
}
