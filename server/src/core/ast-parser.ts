import * as ts from 'typescript';
import { Project, SourceFile, Node } from 'ts-morph';

export interface FileInfo {
  path: string;
  type: 'js' | 'jsx' | 'ts' | 'tsx';
  lines: number;
  imports: ImportInfo[];
  exports: ExportInfo[];
  functions: FunctionInfo[];
  classes: ClassInfo[];
  variables: VariableInfo[];
}

export interface ImportInfo {
  module: string;
  namedImports: string[];
  defaultImport?: string;
  isTypeOnly: boolean;
}

export interface ExportInfo {
  name: string;
  type: 'default' | 'named' | 'reexport';
}

export interface FunctionInfo {
  name: string;
  isAsync: boolean;
  isExported: boolean;
  params: { name: string; type?: string }[];
  returnType?: string;
}

export interface ClassInfo {
  name: string;
  isExported: boolean;
  extends?: string;
  implements: string[];
  methods: { name: string; isStatic: boolean }[];
}

export interface VariableInfo {
  name: string;
  isConst: boolean;
  isExported: boolean;
  type?: string;
}

/**
 * AST解析器 - 使用ts-morph解析代码
 */
export class ASTParser {
  private project: Project;

  constructor() {
    this.project = new Project({
      useInMemoryFileSystem: true,
      compilerOptions: {
        target: ts.ScriptTarget.ES2020 as any,
        module: ts.ModuleKind.CommonJS as any,
        jsx: ts.JsxEmit.React,
        allowJs: true,
        strict: false,
      },
    });
  }

  /**
   * 解析单个文件
   */
  parseFile(filePath: string, content: string): FileInfo {
    const ext = this.getExtension(filePath);
    const sourceFile = this.project.createSourceFile(filePath, content, { overwrite: true });

    return {
      path: filePath,
      type: ext,
      lines: content.split('\n').length,
      imports: this.extractImports(sourceFile),
      exports: this.extractExports(sourceFile),
      functions: this.extractFunctions(sourceFile),
      classes: this.extractClasses(sourceFile),
      variables: this.extractVariables(sourceFile),
    };
  }

  /**
   * 提取导入语句
   */
  private extractImports(sourceFile: SourceFile): ImportInfo[] {
    const imports: ImportInfo[] = [];

    sourceFile.getImportDeclarations().forEach(decl => {
      const moduleSpecifier = decl.getModuleSpecifierValue();
      const isTypeOnly = decl.isTypeOnly();

      const namedImports = decl.getNamedImports().map(n => n.getNameNode().getText());
      const defaultImport = decl.getDefaultImport()?.getText();

      imports.push({
        module: moduleSpecifier,
        namedImports,
        defaultImport: defaultImport || undefined,
        isTypeOnly,
      });
    });

    return imports;
  }

  /**
   * 提取导出语句
   */
  private extractExports(sourceFile: SourceFile): ExportInfo[] {
    const exports: ExportInfo[] = [];

    // 默认导出
    if (sourceFile.getDefaultExportSymbol()) {
      exports.push({ name: 'default', type: 'default' });
    }

    // 命名导出
    sourceFile.getExportDeclarations().forEach(decl => {
      decl.getNamedExports().forEach(exp => {
        exports.push({ name: exp.getName(), type: 'named' });
      });
    });

    // 函数导出
    sourceFile.getFunctions().forEach(fn => {
      if (fn.isExported()) {
        exports.push({ name: fn.getName() || 'anonymous', type: 'named' });
      }
    });

    // 类导出
    sourceFile.getClasses().forEach(cls => {
      if (cls.isExported()) {
        exports.push({ name: cls.getName() || 'anonymous', type: 'named' });
      }
    });

    // 变量导出
    sourceFile.getVariableStatements().forEach(stmt => {
      if (stmt.isExported()) {
        stmt.getDeclarations().forEach(decl => {
          exports.push({ name: decl.getName(), type: 'named' });
        });
      }
    });

    return exports;
  }

  /**
   * 提取函数
   */
  private extractFunctions(sourceFile: SourceFile): FunctionInfo[] {
    const functions: FunctionInfo[] = [];

    sourceFile.getFunctions().forEach(fn => {
      functions.push({
        name: fn.getName() || 'anonymous',
        isAsync: fn.isAsync(),
        isExported: fn.isExported(),
        params: fn.getParameters().map(p => ({
          name: p.getName(),
          type: p.getType().getText(),
        })),
        returnType: fn.getReturnType().getText(),
      });
    });

    return functions;
  }

  /**
   * 提取类
   */
  private extractClasses(sourceFile: SourceFile): ClassInfo[] {
    const classes: ClassInfo[] = [];

    sourceFile.getClasses().forEach(cls => {
      classes.push({
        name: cls.getName() || 'anonymous',
        isExported: cls.isExported(),
        extends: cls.getExtends()?.getText(),
        implements: cls.getImplements().map(i => i.getText()),
        methods: cls.getMethods().map(m => ({
          name: m.getName(),
          isStatic: m.isStatic(),
        })),
      });
    });

    return classes;
  }

  /**
   * 提取变量
   */
  private extractVariables(sourceFile: SourceFile): VariableInfo[] {
    const variables: VariableInfo[] = [];

    sourceFile.getVariableStatements().forEach(stmt => {
      const isConst = stmt.getDeclarationKind() === (ts as any).VariableDeclarationKind?.Const;
      const isExported = stmt.isExported();

      stmt.getDeclarations().forEach(decl => {
        variables.push({
          name: decl.getName(),
          isConst,
          isExported,
          type: decl.getType().getText(),
        });
      });
    });

    return variables;
  }

  /**
   * 获取文件扩展名类型
   */
  private getExtension(filePath: string): 'js' | 'jsx' | 'ts' | 'tsx' {
    if (filePath.endsWith('.tsx')) return 'tsx';
    if (filePath.endsWith('.ts')) return 'ts';
    if (filePath.endsWith('.jsx')) return 'jsx';
    return 'js';
  }
}

export const parser = new ASTParser();
