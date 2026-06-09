import * as ts from 'typescript';
import { Project, SourceFile, SyntaxKind, Node, FunctionDeclaration, VariableDeclaration, CallExpression } from 'ts-morph';

export interface TransformResult {
  success: boolean;
  originalCode: string;
  transformedCode: string;
  changes: ChangeInfo[];
  errors: string[];
  stats: {
    functionsConverted: number;
    variablesTyped: number;
    interfacesGenerated: number;
    importsConverted: number;
  };
}

export interface ChangeInfo {
  type: 'add-type' | 'rename' | 'convert-import' | 'add-interface' | 'convert-module' | 'other';
  description: string;
  line?: number;
}

/**
 * 代码转换器 - 核心JS→TS转换逻辑
 */
export class CodeTransformer {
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
        declaration: true,
      },
    });
  }

  /**
   * JS转TS主函数
   */
  async transformJSToTS(code: string, filePath: string, convertModule: boolean = true): Promise<TransformResult> {
    const changes: ChangeInfo[] = [];
    const errors: string[] = [];
    const stats = {
      functionsConverted: 0,
      variablesTyped: 0,
      interfacesGenerated: 0,
      importsConverted: 0,
    };

    try {
      // 预处理：CommonJS转换为ES模块（可选）
      let processedCode = code;
      if (convertModule) {
        processedCode = this.convertCommonJSToESM(code);
        if (processedCode !== code) {
          changes.push({ type: 'convert-module', description: 'CommonJS转换为ES模块' });
          stats.importsConverted++;
        }
      }

      // 创建源文件
      const tsFilePath = filePath.replace(/\.jsx?$/, '.tsx');
      const sourceFile = this.project.createSourceFile(tsFilePath, processedCode, { overwrite: true });

      // 1. 生成接口（从对象字面量和函数参数推断）
      this.generateInterfaces(sourceFile, changes, stats);

      // 2. 为函数参数添加类型
      this.addFunctionParamTypes(sourceFile, changes, stats);

      // 3. 为变量添加类型注解
      this.addVariableTypes(sourceFile, changes, stats);

      // 4. 添加返回类型
      this.addReturnTypes(sourceFile, changes, stats);

      // 5. 处理回调函数
      this.convertCallbacks(sourceFile, changes);

      // 6. 添加strict模式类型
      this.addStrictModeTypes(sourceFile, changes);

      // 保存修改后的代码
      const transformedCode = sourceFile.getFullText();

      // 后处理：清理和格式化
      const finalCode = this.postProcess(transformedCode);

      return {
        success: true,
        originalCode: code,
        transformedCode: finalCode,
        changes,
        errors,
        stats,
      };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Unknown error');
      return {
        success: false,
        originalCode: code,
        transformedCode: code,
        changes,
        errors,
        stats,
      };
    }
  }

  /**
   * CommonJS转换为ES模块
   */
  private convertCommonJSToESM(code: string): string {
    // 先提取字符串和注释，避免被正则修改
    const placeholders: string[] = [];
    let result = code.replace(
      /(`[\s\S]*?`|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\/\/.*$|\/\*[\s\S]*?\*\/)/gm,
      (match) => {
        placeholders.push(match);
        return `__PLACEHOLDER_${placeholders.length - 1}__`;
      }
    );

    // const/let/var xxx = require('xxx') → import xxx from 'xxx'
    result = result.replace(
      /(?:const|let|var)\s+(\w+)\s*=\s*require\(['"](.+?)['"]\)/g,
      "import $1 from '$2'"
    );

    // const { xxx } = require('xxx') → import { xxx } from 'xxx'
    result = result.replace(
      /(?:const|let|var)\s*\{([^}]+)\}\s*=\s*require\(['"](.+?)['"]\)/g,
      "import { $1 } from '$2'"
    );

    // var/let/const xxx = module.exports = yyy → const xxx = yyy\nexport default xxx
    result = result.replace(
      /(?:var|let|const)\s+(\w+)\s*=\s*module\.exports\s*=\s*(.+?)(?:;|$)/gm,
      'const $1 = $2;\nexport default $1'
    );

    // module.exports = xxx → export default xxx
    result = result.replace(
      /module\.exports\s*=\s*/g,
      'export default '
    );

    // module.exports.xxx = yyy → export const xxx = yyy（命名导出）
    result = result.replace(
      /module\.exports\.(\w+)\s*=\s*/g,
      'export const $1 = '
    );

    // exports.xxx = xxx → export const xxx = （排除 module.exports.xxx）
    result = result.replace(
      /(?<!module\.)exports\.(\w+)\s*=\s*/g,
      'export const $1 = '
    );

    // 恢复字符串和注释
    result = result.replace(/__PLACEHOLDER_(\d+)__/g, (_, index) => placeholders[parseInt(index)]);

    return result;
  }

  /**
   * 生成接口
   */
  private generateInterfaces(sourceFile: SourceFile, changes: ChangeInfo[], stats: any): void {
    const interfaces: string[] = [];

    // 从对象字面量推断接口
    sourceFile.getVariableStatements().forEach(stmt => {
      stmt.getDeclarations().forEach(decl => {
        const init = decl.getInitializer();
        if (init && Node.isObjectLiteralExpression(init)) {
          const name = decl.getName();
          const interfaceName = this.toPascalCase(name) + 'Type';

          const properties = init.getProperties().map(prop => {
            if (Node.isPropertyAssignment(prop)) {
              const propName = prop.getName();
              const propType = this.inferTypeFromInitializer(prop.getInitializer());
              return `  ${propName}: ${propType};`;
            }
            return null;
          }).filter(Boolean);

          if (properties.length > 0) {
            interfaces.push(`interface ${interfaceName} {\n${properties.join('\n')}\n}`);
            changes.push({
              type: 'add-interface',
              description: `为 ${name} 生成接口 ${interfaceName}`,
            });
            stats.interfacesGenerated++;
          }
        }
      });
    });

    // 在最后一个import语句之后添加接口
    if (interfaces.length > 0) {
      const existingText = sourceFile.getFullText();
      const importStatements = sourceFile.getImportDeclarations();

      if (importStatements.length > 0) {
        // 找到最后一个import的位置
        const lastImport = importStatements[importStatements.length - 1];
        const lastImportEnd = lastImport.getEnd();
        const beforeImport = existingText.substring(0, lastImportEnd);
        const afterImport = existingText.substring(lastImportEnd);
        sourceFile.replaceWithText(beforeImport + '\n\n' + interfaces.join('\n\n') + afterImport);
      } else {
        // 没有import，放在开头
        sourceFile.replaceWithText(interfaces.join('\n\n') + '\n\n' + existingText);
      }
    }
  }

  /**
   * 为函数参数添加类型
   */
  private addFunctionParamTypes(sourceFile: SourceFile, changes: ChangeInfo[], stats: any): void {
    sourceFile.getFunctions().forEach(fn => {
      fn.getParameters().forEach(param => {
        if (!param.getTypeNode()) {
          const paramName = param.getName();
          const type = this.inferParamType(param, sourceFile);
          if (type) {
            param.setType(type);
            changes.push({
              type: 'add-type',
              description: `为函数参数 ${param.getName()} 添加类型 ${type}`,
            });
            stats.functionsConverted++;
          }
        }
      });
    });

    // 处理箭头函数
    sourceFile.getVariableStatements().forEach(stmt => {
      stmt.getDeclarations().forEach(decl => {
        const init = decl.getInitializer();
        if (init && (Node.isArrowFunction(init) || Node.isFunctionExpression(init))) {
          const arrowFn = init as any;
          arrowFn.getParameters?.().forEach((param: any) => {
            if (!param.getTypeNode()) {
              const type = this.inferParamType(param, sourceFile);
              if (type) {
                param.setType(type);
                stats.functionsConverted++;
              }
            }
          });
        }
      });
    });
  }

  /**
   * 推断参数类型
   */
  private inferParamType(param: any, sourceFile: SourceFile): string | null {
    const paramName = param.getName();

    // 查找函数调用处，看参数是如何使用的
    const funcName = param.getParent()?.getName();

    // 如果是命名函数，尝试从调用处推断类型
    if (funcName) {
      let inferredType: string | null = null;
      sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression).forEach(call => {
        const expression = call.getExpression();
        if (Node.isIdentifier(expression) && expression.getText() === funcName) {
          const args = call.getArguments();
          const paramIndex = param.getParent()?.getParameters()?.indexOf(param) ?? -1;
          if (paramIndex >= 0 && args[paramIndex]) {
            const argType = this.inferTypeFromInitializer(args[paramIndex]);
            if (argType) inferredType = argType;
          }
        }
      });
      if (inferredType) return inferredType;
    }

    // 根据参数名推断（无论命名函数还是匿名函数都适用）
    if (paramName === 'err' || paramName === 'error') return 'Error | null';
    if (paramName === 'data' || paramName === 'result') return 'any';
    if (paramName === 'req') return 'Request';
    if (paramName === 'res') return 'Response';
    if (paramName === 'next') return 'NextFunction';

    return 'any';
  }

  /**
   * 为变量添加类型
   */
  private addVariableTypes(sourceFile: SourceFile, changes: ChangeInfo[], stats: any): void {
    sourceFile.getVariableStatements().forEach(stmt => {
      stmt.getDeclarations().forEach(decl => {
        if (!decl.getTypeNode() && decl.getInitializer()) {
          const type = this.inferTypeFromInitializer(decl.getInitializer());
          if (type && type !== 'any') {
            decl.setType(type);
            changes.push({
              type: 'add-type',
              description: `为变量 ${decl.getName()} 添加类型 ${type}`,
            });
            stats.variablesTyped++;
          }
        }
      });
    });
  }

  /**
   * 添加返回类型
   */
  private addReturnTypes(sourceFile: SourceFile, changes: ChangeInfo[], stats: any): void {
    sourceFile.getFunctions().forEach(fn => {
      if (!fn.getReturnTypeNode()) {
        const returnType = this.inferReturnType(fn);
        if (returnType) {
          fn.setReturnType(returnType);
          changes.push({
            type: 'add-type',
            description: `为函数 ${fn.getName()} 添加返回类型 ${returnType}`,
          });
        }
      }
    });
  }

  /**
   * 推断返回类型
   */
  private inferReturnType(fn: FunctionDeclaration): string | null {
    const body = fn.getBody();
    if (!body) return null;

    // 查找return语句
    const returnStatements = body.getDescendantsOfKind(SyntaxKind.ReturnStatement);
    if (returnStatements.length === 0) return 'void';

    // 收集所有return类型，取最常见的
    const returnTypes = new Map<string, number>();
    for (const returnStmt of returnStatements) {
      const expr = returnStmt.getExpression();
      if (expr) {
        const type = this.inferTypeFromInitializer(expr);
        if (type) {
          returnTypes.set(type, (returnTypes.get(type) || 0) + 1);
        }
      }
    }

    if (returnTypes.size === 0) return 'void';

    // 如果所有return类型一致，使用该类型
    if (returnTypes.size === 1) {
      return returnTypes.keys().next().value!;
    }

    // 多个不同返回类型：使用出现频率最高的类型
    let maxCount = 0;
    let mostFrequentType = 'unknown';
    for (const [type, count] of returnTypes) {
      if (count > maxCount) {
        maxCount = count;
        mostFrequentType = type;
      }
    }
    return mostFrequentType;
  }

  /**
   * 转换回调函数
   */
  private convertCallbacks(sourceFile: SourceFile, changes: ChangeInfo[]): void {
    // Node.js error-first回调模式：只针对已知的异步API（注意：setTimeout/setInterval不是error-first）
    const errorFirstCallbacks = new Set([
      'readFile', 'writeFile', 'appendFile', 'unlink', 'readdir', 'stat',
      'mkdir', 'rmdir', 'rename', 'access', 'chmod', 'chown', 'link',
      'symlink', 'readlink', 'realpath', 'truncate', 'fstat',
      'exec', 'execFile', 'spawn', 'fork',
    ]);

    sourceFile.getDescendantsOfKind(SyntaxKind.CallExpression).forEach(call => {
      const expression = call.getExpression();
      const callName = Node.isIdentifier(expression) ? expression.getText() : '';
      const isKnownErrorFirst = errorFirstCallbacks.has(callName);

      const args = call.getArguments();
      args.forEach(arg => {
        if (Node.isArrowFunction(arg) || Node.isFunctionExpression(arg)) {
          const fn = arg as any;
          const paramCount = fn.getParameters?.()?.length || 0;

          // 只对已知的Node.js错误优先回调模式添加类型
          if (isKnownErrorFirst && paramCount === 2) {
            fn.getParameters?.().forEach((param: any, index: number) => {
              if (!param.getTypeNode()) {
                if (index === 0) param.setType('Error | null');
                else if (index === 1) param.setType('any');
              }
            });
          }
        }
      });
    });
  }

  /**
   * 添加strict模式类型
   */
  private addStrictModeTypes(sourceFile: SourceFile, changes: ChangeInfo[]): void {
    // 为可能为null的变量添加可选类型
    sourceFile.getVariableStatements().forEach(stmt => {
      stmt.getDeclarations().forEach(decl => {
        // 如果已经有类型注解，跳过避免重复
        if (decl.getTypeNode()) return;

        const init = decl.getInitializer();
        if (init && Node.isCallExpression(init)) {
          const expr = init.getExpression().getText();
          // 常见的可能返回null的函数
          if (expr.includes('getElementById') || expr.includes('querySelector')) {
            decl.setType(`${decl.getType().getText()} | null`);
          }
        }
      });
    });
  }

  /**
   * 类型推断
   */
  private inferTypeFromInitializer(initializer: any): string | null {
    if (!initializer) return null;

    const kind = initializer.getKind();

    // 字符串字面量
    if (kind === SyntaxKind.StringLiteral) return 'string';

    // 模板字符串
    if (kind === SyntaxKind.TemplateExpression) return 'string';

    // 数字字面量
    if (kind === SyntaxKind.NumericLiteral) return 'number';

    // BigInt
    if (kind === SyntaxKind.BigIntLiteral) return 'bigint';

    // 布尔字面量
    if (kind === SyntaxKind.TrueKeyword || kind === SyntaxKind.FalseKeyword) return 'boolean';

    // null
    if (kind === SyntaxKind.NullKeyword) return 'null';

    // undefined
    if (kind === SyntaxKind.UndefinedKeyword) return 'undefined';

    // 数组
    if (kind === SyntaxKind.ArrayLiteralExpression) {
      const elements = initializer.getElements();
      if (elements.length > 0) {
        const elementType = this.inferTypeFromInitializer(elements[0]);
        if (elementType) return `${elementType}[]`;
      }
      return 'any[]';
    }

    // 对象
    if (kind === SyntaxKind.ObjectLiteralExpression) {
      const properties = initializer.getProperties();
      if (properties.length > 0) {
        const propTypes = properties.map((prop: any) => {
          if (Node.isPropertyAssignment(prop)) {
            const name = prop.getName();
            const type = this.inferTypeFromInitializer(prop.getInitializer());
            return `${name}: ${type || 'any'}`;
          }
          return null;
        }).filter(Boolean);
        return `{ ${propTypes.join('; ')} }`;
      }
      return 'Record<string, any>';
    }

    // new 表达式
    if (kind === SyntaxKind.NewExpression) {
      const className = initializer.getExpression().getText();
      return className;
    }

    // 函数调用
    if (kind === SyntaxKind.CallExpression) {
      const callExpr = initializer as CallExpression;
      const expr = callExpr.getExpression().getText();

      // 常见函数的返回类型（精确匹配）
      if (expr === 'Array' || expr === 'Array.from') return 'any[]';
      if (expr === 'Array.isArray') return 'boolean';
      if (expr === 'Object') return 'Record<string, any>';
      if (expr === 'Object.keys') return 'string[]';
      if (expr === 'Object.values') return 'any[]';
      if (expr === 'JSON.parse') return 'any';
      if (expr === 'parseInt' || expr === 'parseFloat') return 'number';
      if (expr === 'String') return 'string';
      if (expr === 'Number') return 'number';
      if (expr === 'Boolean') return 'boolean';

      // Promise
      if (expr === 'Promise.resolve' || expr === 'Promise.reject') return 'Promise<any>';
    }

    // 箭头函数
    if (kind === SyntaxKind.ArrowFunction) {
      const params = initializer.getParameters();
      const paramTypes = params.map((p: any) => {
        const type = p.getTypeNode()?.getText() || this.inferParamType(p, initializer.getSourceFile()) || 'any';
        return type;
      }).join(', ');
      const returnType = this.inferReturnType(initializer);
      return `(${paramTypes}) => ${returnType || 'void'}`;
    }

    // 条件表达式
    if (kind === SyntaxKind.ConditionalExpression) {
      const whenTrue = initializer.getWhenTrue();
      const whenFalse = initializer.getWhenFalse();
      const trueType = this.inferTypeFromInitializer(whenTrue);
      const falseType = this.inferTypeFromInitializer(whenFalse);
      if (trueType && falseType && trueType === falseType) return trueType;
    }

    return null;
  }

  /**
   * 驼峰命名转换
   */
  private toPascalCase(str: string): string {
    return str
      .split(/[-_\s]+/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join('');
  }

  /**
   * 后处理
   */
  private postProcess(code: string): string {
    // 清理重复的import
    const lines = code.split('\n');
    const imports = new Set<string>();
    const result: string[] = [];

    for (const line of lines) {
      if (line.trimStart().startsWith('import ')) {
        // 标准化比较：去除分号、多余空格、引号差异
        const importKey = line.trim().replace(/;$/, '').replace(/\s+/g, ' ').replace(/['"]/g, "'");
        if (!imports.has(importKey)) {
          imports.add(importKey);
          result.push(line);
        }
      } else {
        result.push(line);
      }
    }

    // 清理重复的export default（只保留最后一个）
    const exportDefaultPositions: number[] = [];
    for (let i = 0; i < result.length; i++) {
      if (result[i].trim().startsWith('export default ')) {
        exportDefaultPositions.push(i);
      }
    }

    if (exportDefaultPositions.length > 1) {
      // 找到最后一个 export default 的位置
      const lastExportIndex = exportDefaultPositions[exportDefaultPositions.length - 1];
      // 移除前面的 export default
      for (let i = 0; i < lastExportIndex; i++) {
        if (result[i].trim().startsWith('export default ')) {
          result[i] = '';
        }
      }
    }

    return result.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /**
   * 仅转换CommonJS为ESM（不做类型推断）
   */
  async transformCommonJSToESMOnly(code: string, filePath: string): Promise<TransformResult> {
    const changes: ChangeInfo[] = [];
    const errors: string[] = [];
    const stats = {
      functionsConverted: 0,
      variablesTyped: 0,
      interfacesGenerated: 0,
      importsConverted: 0,
    };

    try {
      // 只做CommonJS转换为ES模块
      const processedCode = this.convertCommonJSToESM(code);

      if (processedCode !== code) {
        changes.push({ type: 'convert-module', description: 'CommonJS转换为ES模块' });
        stats.importsConverted++;
      }

      // 保存修改后的代码
      const finalCode = this.postProcess(processedCode);

      return {
        success: true,
        originalCode: code,
        transformedCode: finalCode,
        changes,
        errors,
        stats,
      };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Unknown error');
      return {
        success: false,
        originalCode: code,
        transformedCode: code,
        changes,
        errors,
        stats,
      };
    }
  }

}

export const transformer = new CodeTransformer();
