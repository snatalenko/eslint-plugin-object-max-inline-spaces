import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';
import { objectMaxInlineSpaces } from '../src/rules/object-max-inline-spaces.js';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const ruleTester = new RuleTester();

ruleTester.run('object-max-inline-spaces', objectMaxInlineSpaces, {
	valid: [
		// 4 spaces: `{_a,_b,_c_}`
		'const o = { a, b, c };',
		'const o = {};',
		'const o = { a: 1 };',
		// each object evaluated separately
		`const o = {
  a,
  ...b,
  c: { d, e, f }
};`,
		// nested objects do not add to the outer count: `{_x:_{…}_}` = 3
		'const o = { x: { a, b, c } };',
		// function bodies are skipped too: `{_fn()_{…}_}` = 3
		'const o = { fn() { return a + b + c + d; } };',
		// destructuring
		'const { a, b, c } = o;',
		`const {
  a,
  b,
  c,
  d
} = o;`,
		// type annotation on a pattern is outside the braces
		'function f({ a, b }: { a: string; b: number }) {}',
		// spaces inside strings are not counted
		`const o = { a: 'one two three four five' };`,
		// a line comment prevents collapsing
		`const o = {
  a, // why
  b
};`,
		// consistent: false allows a fully multiline short object
		{
			code: `const o = {
  a,
  b
};`,
			options: [{ consistent: false }]
		},
		{
			code: 'const o = { a, b, c, d, e };',
			options: [{ max: 6 }]
		},
		{
			code: 'const o = {a, b, c, d};',
			options: [{ objectCurlySpacing: 'never' }]
		},
		// maxSimple: shorthand and plain-name spreads use their own limit
		{
			code: 'const o = { a, b, c, d, e, f };',
			options: [{ maxSimple: 10 }]
		},
		{
			code: 'const o = { a, ...b, c, ...d, e };',
			options: [{ maxSimple: 10 }]
		},
		{
			code: 'const { a, b, c, d, ...rest } = o;',
			options: [{ maxSimple: 10 }]
		},
		{
			code: 'const o = { a, b, c, d, e, f, g, h, i, j, k, l, m, n };',
			options: [{ maxSimple: Infinity }]
		}
	],
	invalid: [
		{
			// inconsistent: newline after `{` but properties share a line
			code: `const o = {
  a, b, c
};`,
			output: 'const o = { a, b, c };',
			errors: [{ messageId: 'shouldBeInline' }]
		},
		{
			// fully multiline but fits: must be inline when consistent
			code: `const o = {
  a,
  b,
  c,
};`,
			output: 'const o = { a, b, c };',
			errors: [{ messageId: 'shouldBeInline', data: { spaces: 4, max: 4 } }]
		},
		{
			// 5 spaces: `{_a,_...b,_c:_1_}`
			code: 'const o = { a, ...b, c: 1 };',
			output: `const o = {
  a,
  ...b,
  c: 1
};`,
			errors: [{ messageId: 'tooManySpaces', data: { spaces: 5, max: 4 } }]
		},
		{
			// outer has 5 spaces, inner object only 4
			code: 'const o = { a, ...b, c: { d, e, f } };',
			output: `const o = {
  a,
  ...b,
  c: { d, e, f }
};`,
			errors: [{ messageId: 'tooManySpaces' }]
		},
		{
			// inner object has too many spaces, outer is fine
			code: 'const o = { x: { a, b, c, d } };',
			output: `const o = { x: {
  a,
  b,
  c,
  d
} };`,
			errors: [{ messageId: 'tooManySpaces' }]
		},
		{
			// partially split object over the limit
			code: `const o = {
  a, b,
  c, d
};`,
			output: `const o = {
  a,
  b,
  c,
  d
};`,
			errors: [{ messageId: 'tooManySpaces' }]
		},
		{
			// indentation follows the line of the opening brace
			code: `function f() {
    return { a, b, c, d };
}`,
			output: `function f() {
    return {
      a,
      b,
      c,
      d
    };
}`,
			errors: [{ messageId: 'tooManySpaces' }]
		},
		{
			code: 'const { a, b, c, d } = o;',
			output: `const {
	a,
	b,
	c,
	d
} = o;`,
			options: [{ indent: 'tab' }],
			errors: [{ messageId: 'tooManySpaces' }]
		},
		{
			// consistent: false still rejects mixed layouts
			code: `const o = { a,
  b };`,
			output: 'const o = { a, b };',
			options: [{ consistent: false }],
			errors: [{ messageId: 'inconsistent' }]
		},
		{
			code: `const o = {
  a,
  b
};`,
			output: 'const o = {a, b};',
			options: [{ objectCurlySpacing: 'never' }],
			errors: [{ messageId: 'shouldBeInline', data: { spaces: 1, max: 4 } }]
		},
		{
			// spaces inside values count: `{_a:_b_+_c_}`
			code: 'const o = { a: b + c };',
			output: `const o = {
  a: b + c
};`,
			errors: [{ messageId: 'tooManySpaces', data: { spaces: 5, max: 4 } }]
		},
		{
			// simple object over maxSimple
			code: 'const o = { a, b, c, d };',
			output: `const o = {
  a,
  b,
  c,
  d
};`,
			options: [{ max: 10, maxSimple: 4 }],
			errors: [{ messageId: 'tooManySpaces', data: { spaces: 5, max: 4 } }]
		},
		{
			// simple object within maxSimple must stay inline when consistent
			code: `const o = {
  a,
  b,
  c,
  d,
  e
};`,
			output: 'const o = { a, b, c, d, e };',
			options: [{ maxSimple: 10 }],
			errors: [{ messageId: 'shouldBeInline', data: { spaces: 6, max: 10 } }]
		},
		// not simple: a key with a value, a key with a plain-name value, a spread of a member expression, a method
		...([
			['a, b: 1, c', 'a,\n  b: 1,\n  c'],
			['a, b: c, d', 'a,\n  b: c,\n  d'],
			['a, ...b.c, d, e', 'a,\n  ...b.c,\n  d,\n  e'],
			['a, b() {}, c', 'a,\n  b() {},\n  c']
		] as const).map(([inline, split]) => ({
			code: `const o = { ${inline} };`,
			output: `const o = {\n  ${split}\n};`,
			options: [{ maxSimple: 100 }] as [{ maxSimple: number }],
			errors: [{ messageId: 'tooManySpaces' as const }]
		})),
		{
			// a default value makes a destructured property non-simple
			code: 'const { a = 1, b, c } = o;',
			output: `const {
  a = 1,
  b,
  c
} = o;`,
			options: [{ maxSimple: 100 }],
			errors: [{ messageId: 'tooManySpaces' }]
		},
		{
			// reported, but not auto-fixed, when comments sit between properties
			code: 'const o = { a, /* x */ b, c, d };',
			output: null,
			errors: [{ messageId: 'tooManySpaces' }]
		}
	]
});
