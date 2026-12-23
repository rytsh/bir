import protobuf from "protobufjs";

export interface ProtoSchema {
  types: string[];
  decode: (type: string, bytes: Uint8Array) => string;
}

export function loadProtoSchema(source: string): ProtoSchema {
  const root = new protobuf.Root();
  const { imports = [], weakImports = [] } = protobuf.parse(source, root, { keepCase: true });
  const missing: string[] = [];
  for (const name of [...imports, ...weakImports]) {
    const common = protobuf.common.get(name);
    if (common?.nested) root.addJSON(common.nested);
    else missing.push(name);
  }
  try {
    root.resolveAll();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(missing.length ? `${reason}. Paste the content of ${missing.join(", ")} into the same box.` : reason);
  }

  const types: string[] = [];
  const visit = (namespace: protobuf.NamespaceBase): void => {
    for (const item of namespace.nestedArray) {
      if (item instanceof protobuf.Type && !item.group) types.push(item.fullName.slice(1));
      if (item instanceof protobuf.Namespace) visit(item);
    }
  };
  visit(root);
  const own = types.filter((name) => !name.startsWith("google.protobuf."));
  if (!own.length) throw new Error("The .proto file has no messages.");
  return {
    types: own,
    decode: (name, bytes) => {
      const type = root.lookupType(name);
      return JSON.stringify(type.toObject(type.decode(bytes), { longs: String, enums: String, bytes: String, json: true }), null, 2);
    },
  };
}
