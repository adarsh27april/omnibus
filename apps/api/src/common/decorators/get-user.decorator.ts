import type { User } from "@omnibus/shared";

export const GetUser = () => (target: Object, propertyKey: string | symbol) => {
  // No-op decorator; the value is injected by the controller method signature
};