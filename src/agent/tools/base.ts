export interface ToolParameter {
  type: string;
  description?: string;
  enum?: string[];
  items?: ToolParameter;
  properties?: Record<string, ToolParameter>;
  required?: boolean;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, ToolParameter>;
    required?: string[];
  };
}

export abstract class Tool {
  abstract get name(): string;
  abstract get description(): string;
  abstract get parameters(): Record<string, ToolParameter>;

  abstract execute(params: Record<string, unknown>): Promise<string>;

  getDefinition(): ToolDefinition {
    const required = Object.entries(this.parameters)
      .filter(([_, param]) => param.required)
      .map(([name]) => name);

    return {
      name: this.name,
      description: this.description,
      parameters: {
        type: "object",
        properties: this.parameters,
        required: required.length > 0 ? required : undefined,
      },
    };
  }

  toOpenAIFunction(): Record<string, unknown> {
    // Remove 'required' field from individual parameters for schema compliance
    const cleanProperties: Record<string, Omit<ToolParameter, 'required'>> = {};
    for (const [name, param] of Object.entries(this.parameters)) {
      const { required: _, ...rest } = param;
      cleanProperties[name] = rest;
    }

    return {
      type: "function",
      function: {
        name: this.name,
        description: this.description,
        parameters: {
          type: "object",
          properties: cleanProperties,
          required: Object.entries(this.parameters)
            .filter(([_, param]) => param.required)
            .map(([name]) => name),
        },
      },
    };
  }

  validateParams(params: Record<string, unknown>): string[] {
    const errors: string[] = [];

    for (const [name, param] of Object.entries(this.parameters)) {
      if (param.required && !(name in params)) {
        errors.push(`Missing required parameter: ${name}`);
        continue;
      }

      if (name in params && params[name] !== undefined) {
        const value = params[name];
        const typeError = this.validateType(name, value, param);
        if (typeError) {
          errors.push(typeError);
        }
      }
    }

    return errors;
  }

  private validateType(name: string, value: unknown, param: ToolParameter): string | null {
    switch (param.type) {
      case "string":
        if (typeof value !== "string") {
          return `Parameter ${name} must be a string`;
        }
        if (param.enum && !param.enum.includes(value)) {
          return `Parameter ${name} must be one of: ${param.enum.join(", ")}`;
        }
        break;
      case "number":
      case "integer":
        if (typeof value !== "number") {
          return `Parameter ${name} must be a number`;
        }
        break;
      case "boolean":
        if (typeof value !== "boolean") {
          return `Parameter ${name} must be a boolean`;
        }
        break;
      case "array":
        if (!Array.isArray(value)) {
          return `Parameter ${name} must be an array`;
        }
        break;
      case "object":
        if (typeof value !== "object" || Array.isArray(value)) {
          return `Parameter ${name} must be an object`;
        }
        break;
    }
    return null;
  }
}