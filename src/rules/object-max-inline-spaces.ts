import { ESLintUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';

export type Options = [
	{
		/** Max number of spaces an object may contain when written on one line. */
		max?: number;
		/**
		 * Limit for simple objects, whose properties are all shorthand (`a`) or spreads of a plain name (`...a`).
		 * Defaults to `max`. Use `Infinity` to never split simple objects.
		 */
		maxSimple?: number;
		/**
		 * `true`: an object that fits within `max` must be on one line.
		 * `false`: it may be on one line or fully multiline (but not a mix of both).
		 */
		consistent?: boolean;
		/** Padding inside braces in the one-line form: `{ a }` vs `{a}`. Affects counting and the fixer. */
		objectCurlySpacing?: 'always' | 'never';
		/** Indentation unit the fixer uses when breaking an object onto lines. */
		indent?: number | 'tab';
	}
];

export type MessageIds = 'tooManySpaces' | 'shouldBeInline' | 'inconsistent';

type Token = TSESTree.Token;
type ObjectNode = TSESTree.ObjectExpression | TSESTree.ObjectPattern;

/** A gap between two tokens that determines the object's layout. */
interface StructuralGap {
	from: Token;
	to: Token;
	/** Spaces this gap contributes to the one-line form. */
	inlineSpaces: number;
	/** Replacement text for this gap in the one-line form. */
	inlineText: string;
	isClosing: boolean;
	hasComments: boolean;
	hasNewline: boolean;
}

const createRule = ESLintUtils.RuleCreator.withoutDocs;

export const objectMaxInlineSpaces = createRule<Options, MessageIds>({
	meta: {
		type: 'layout',
		docs: {
			description:
				'Require objects to be split onto separate lines when their one-line form contains more than `max` spaces, and kept on one line otherwise'
		},
		fixable: 'whitespace',
		schema: [
			{
				type: 'object',
				properties: {
					max: { type: 'integer', minimum: 0 },
					maxSimple: { type: 'number', minimum: 0 },
					consistent: { type: 'boolean' },
					objectCurlySpacing: { type: 'string', enum: ['always', 'never'] },
					indent: { oneOf: [{ type: 'integer', minimum: 0 }, { type: 'string', enum: ['tab'] }] }
				},
				additionalProperties: false
			}
		],
		messages: {
			tooManySpaces: 'Object has {{spaces}} spaces (max {{max}}); put each property on its own line.',
			shouldBeInline: 'Object has {{spaces}} spaces (max {{max}}); keep it on one line.',
			inconsistent: 'Object layout is inconsistent; put either all properties on one line or each on its own line.'
		}
	},
	defaultOptions: [{ max: 4, consistent: true, objectCurlySpacing: 'always', indent: 2 }],

	create(context, [options]) {
		const max = options.max ?? 4;
		const maxSimple = options.maxSimple ?? max;
		const consistent = options.consistent ?? true;
		const pad = (options.objectCurlySpacing ?? 'always') === 'always' ? 1 : 0;
		const indentUnit = options.indent === 'tab' ? '\t' : ' '.repeat(options.indent ?? 2);
		const sourceCode = context.sourceCode;
		const text = sourceCode.text;

		/**
		 * Start offset of every brace-delimited construct (nested objects, blocks, type literals…)
		 * mapped to the start offset of its closing brace. Their contents are evaluated separately,
		 * so they are skipped when counting the spaces of an enclosing object.
		 */
		const nested = new Map<number, number>();

		function getBraces(node: ObjectNode): { open: Token; close: Token } {
			const open = sourceCode.getFirstToken(node)!;
			const last = node.properties.at(-1);
			let close = last ? sourceCode.getTokenAfter(last)! : sourceCode.getTokenAfter(open)!;
			if (close.value === ',')
				close = sourceCode.getTokenAfter(close)!;
			return { open, close };
		}

		function recordObject(node: ObjectNode) {
			const { open, close } = getBraces(node);
			nested.set(open.range[0], close.range[0]);
		}

		function recordBlock(node: TSESTree.Node) {
			nested.set(node.range[0], node.range[1] - 1);
		}

		function lineIndent(line: number): string {
			return /^\s*/.exec(sourceCode.lines[line - 1])![0];
		}

		function makeGap(from: Token, to: Token, inlineSpaces: number, isClosing = false): StructuralGap {
			return {
				from,
				to,
				inlineSpaces,
				inlineText: ' '.repeat(inlineSpaces),
				isClosing,
				hasComments: sourceCode.commentsExistBetween(from, to),
				hasNewline: from.loc.end.line !== to.loc.start.line
			};
		}

		function getStructuralGaps(node: ObjectNode, open: Token, close: Token): StructuralGap[] {
			const gaps: StructuralGap[] = [];
			node.properties.forEach((prop, i) => {
				const first = sourceCode.getFirstToken(prop)!;
				gaps.push(makeGap(i === 0 ? open : sourceCode.getTokenBefore(first)!, first, i === 0 ? pad : 1));
			});
			gaps.push(makeGap(sourceCode.getTokenBefore(close)!, close, pad, true));
			return gaps;
		}

		/** Counts spaces in the object's one-line form, skipping nested brace-delimited constructs. */
		function countSpaces(open: Token, close: Token, gaps: StructuralGap[]): number {
			const canonical = new Map<number, number>();
			for (const gap of gaps) {
				if (!gap.hasComments)
					canonical.set(gap.from.range[1], gap.inlineSpaces);
			}

			let spaces = 0;
			let prev: TSESTree.Token = open;
			let cur = sourceCode.getTokenAfter(prev, { includeComments: true });
			while (cur && cur.range[0] <= close.range[0]) {
				const fixed = canonical.get(prev.range[1]);
				if (fixed !== undefined)
					spaces += fixed;
				else if (/\s/.test(text.slice(prev.range[1], cur.range[0])))
					spaces += 1;

				if (cur === close || cur.range[0] === close.range[0])
					break;

				const skipTo = cur.value === '{' ? nested.get(cur.range[0]) : undefined;
				prev = skipTo !== undefined
					? sourceCode.getTokenByRangeStart(skipTo, { includeComments: true })!
					: cur;
				cur = sourceCode.getTokenAfter(prev, { includeComments: true });
			}
			return spaces;
		}

		/** Every property is shorthand (`a`) or a spread of a plain name (`...a`). */
		function isSimple(node: ObjectNode): boolean {
			return node.properties.every(prop => {
				if (prop.type === 'Property')
					return prop.shorthand && prop.value.type === 'Identifier';
				return prop.argument.type === 'Identifier';
			});
		}

		function check(node: ObjectNode) {
			if (node.properties.length === 0)
				return;

			const { open, close } = getBraces(node);
			const gaps = getStructuralGaps(node, open, close);
			const spaces = countSpaces(open, close, gaps);
			const limit = isSimple(node) ? maxSimple : max;

			const isInline = gaps.every(g => !g.hasNewline);
			const isMultiline = gaps.every(g => g.hasNewline);
			const hasComments = gaps.some(g => g.hasComments);

			const loc = { start: open.loc.start, end: close.loc.end };
			const data = { spaces, max: limit };

			const toMultiline = (fixer: TSESLint.RuleFixer) => {
				if (hasComments)
					return null;
				const base = lineIndent(open.loc.start.line);
				return gaps
					.filter(g => !g.hasNewline)
					.map(g => fixer.replaceTextRange(
						[g.from.range[1], g.to.range[0]],
						`\n${g.isClosing ? base : base + indentUnit}`
					));
			};

			const toInline = (fixer: TSESLint.RuleFixer) => {
				if (hasComments)
					return null;
				return gaps.map(g => {
					// drop a trailing comma: `a,\n}` -> `a }`
					if (g.isClosing && g.from.value === ',') {
						const beforeComma = sourceCode.getTokenBefore(g.from)!;
						return fixer.replaceTextRange([beforeComma.range[1], g.to.range[0]], g.inlineText);
					}
					return fixer.replaceTextRange([g.from.range[1], g.to.range[0]], g.inlineText);
				});
			};

			if (spaces > limit) {
				if (!isMultiline)
					context.report({ node, loc, messageId: 'tooManySpaces', data, fix: toMultiline });
			}
			else if (consistent && !hasComments) {
				if (!isInline)
					context.report({ node, loc, messageId: 'shouldBeInline', data, fix: toInline });
			}
			else if (!isInline && !isMultiline) {
				context.report({ node, loc, messageId: 'inconsistent', data, fix: toInline });
			}
		}

		return {
			ObjectExpression: recordObject,
			ObjectPattern: recordObject,
			'BlockStatement, ClassBody, TSTypeLiteral, TSInterfaceBody, TSMappedType': recordBlock,
			'ObjectExpression:exit': check,
			'ObjectPattern:exit': check
		};
	}
});
