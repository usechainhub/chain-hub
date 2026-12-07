import path from "node:path";

import type { AssetDetail, AssetKind } from "@chain-hub/contracts";

import { removeManagedFile, removeProjectedSkill, writeManagedFile } from "./files.js";
import { removeInvokedSkill, writeInvokedSkill } from "./invoke-skill.js";
import { removeMcpServer, writeMcpServer } from "./mcp-config.js";
import { projectSkillSidecars } from "./skill-sidecars.js";
import type { EditorAdapter } from "./types.js";

export interface WriteContext {
  chainHome: string;
  homeDir: string;
  options?: { force?: boolean };
}

/** How one editor projects one asset kind. Write and remove always come as a pair. */
export interface KindHandler {
  write(context: WriteContext, asset: AssetDetail): Promise<void>;
  remove(homeDir: string, name: string): Promise<void>;
}

/** An editor supports exactly the kinds it has a handler for — there is no fallthrough. */
export type KindHandlers = Partial<Record<AssetKind, KindHandler>>;

type TargetPath = (homeDir: string, name: string) => string;
type BuildContent = (asset: AssetDetail) => string;

export function supportedKindsOf(handlers: KindHandlers): AssetKind[] {
  return Object.keys(handlers) as AssetKind[];
}

/** The per-asset half of an EditorAdapter; kinds without a handler are skipped. */
export function handlerMethods(handlers: KindHandlers): Pick<EditorAdapter, "writeAsset" | "removeAsset"> {
  return {
    async writeAsset(chainHome, homeDir, asset, options) {
      await handlers[asset.kind]?.write({ chainHome, homeDir, options }, asset);
    },
    async removeAsset(_chainHome, homeDir, kind, name) {
      await handlers[kind]?.remove(homeDir, name);
    }
  };
}

function managedOptions({ chainHome, homeDir, options }: WriteContext) {
  return { ...options, backup: { chainHome, homeDir } };
}

export function managedFileHandler(target: TargetPath, build: BuildContent): KindHandler {
  return {
    write: (context, asset) =>
      writeManagedFile(target(context.homeDir, asset.name), build(asset), "frontmatter", managedOptions(context)),
    remove: (homeDir, name) => removeManagedFile(target(homeDir, name))
  };
}

/** A skill folder: SKILL.md plus its scripts and references. */
export function skillHandler(target: TargetPath, build: BuildContent): KindHandler {
  return {
    async write(context, asset) {
      const filePath = target(context.homeDir, asset.name);
      await writeManagedFile(filePath, build(asset), "frontmatter", managedOptions(context));
      await projectSkillSidecars(context.chainHome, path.dirname(filePath), asset.name);
    },
    remove: (homeDir, name) => removeProjectedSkill(target(homeDir, name))
  };
}

/** A prompt or workflow projected as a user-invoked skill. */
export function invokedSkillHandler(
  kind: "prompts" | "workflows",
  target: TargetPath,
  build: BuildContent
): KindHandler {
  return {
    write: (context, asset) =>
      writeInvokedSkill(target(context.homeDir, asset.name), build(asset), asset, managedOptions(context)),
    remove: (homeDir, name) => removeInvokedSkill(target(homeDir, name), kind, name)
  };
}

export function mcpServerHandler(
  configPath: (homeDir: string) => string,
  options?: Parameters<typeof writeMcpServer>[2]
): KindHandler {
  return {
    async write({ homeDir }, asset) {
      await writeMcpServer(configPath(homeDir), asset, options);
    },
    async remove(homeDir, name) {
      await removeMcpServer(configPath(homeDir), name);
    }
  };
}
