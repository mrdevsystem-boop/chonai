import { registerDecorator, ValidationArguments, ValidationOptions } from "class-validator";

/**
 * P0 (ARCHITECTURE.md Revision 4 §D2, Owner decision Step 2D #9):
 * at-least-one-of presence rule — passes when at least one of the named
 * sibling properties has a non-empty value; fails only when all of them are
 * absent/empty. Deliberately a check on PRESENCE only — each identifier's
 * own format/normalization rule (e.g. `phone`'s existing `@Matches`) is left
 * completely unchanged and lives on that property as before.
 *
 * Deliberately NOT implemented via `@IsOptional()`/`@ValidateIf()` attached
 * directly to `phone` or `email`: class-validator gates ALL validators
 * registered on the SAME property when that property's own `@IsOptional`/
 * `@ValidateIf` condition evaluates false — not just the decorator that
 * declared the condition. Attaching this rule straight to `phone` would
 * therefore make it get skipped precisely when `phone` is the one that's
 * absent, which is exactly the case this rule exists to catch (and
 * symmetrically for `email`). It is therefore attached to its own
 * always-evaluated marker property instead (see `InviteMemberDto`), a
 * standard class-validator pattern for cross-field "at least one of N"
 * rules.
 */
export function AtLeastOneOf(properties: string[], validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: "atLeastOneOf",
      target: object.constructor,
      propertyName,
      options: validationOptions,
      constraints: [properties],
      validator: {
        validate(_value: unknown, args: ValidationArguments) {
          const [props] = args.constraints as [string[]];
          const source = args.object as Record<string, unknown>;
          return props.some((p) => {
            const v = source[p];
            return v !== undefined && v !== null && v !== "";
          });
        },
        defaultMessage(args: ValidationArguments) {
          const [props] = args.constraints as [string[]];
          return `At least one of ${props.join(" or ")} must be provided`;
        },
      },
    });
  };
}
