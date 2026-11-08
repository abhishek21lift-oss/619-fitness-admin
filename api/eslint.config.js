import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "src/generated", "openapi.json"] },
  ...tseslint.configs.recommended
);
