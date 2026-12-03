# eslint-plugin-object-max-inline-spaces

Splits an object onto separate lines when its one-line form has more than `max` spaces, and keeps it on one line otherwise. Nested objects (and function bodies, type literals) are evaluated separately and don't count toward the outer object's spaces.

```js
// max: 4, consistent: true
{ a, b, c }                       // ok: 4 spaces
{ a, ...b, c: 1 }                 // error: 5 spaces → each property on its own line
{
  a, b, c
}                                 // error: fits in 4 → keep on one line
{
  a,
  ...b,
  c: { d, e, f }                  // ok: outer has 5, inner has 4
}
```

## Setup

```sh
npm i -D github:snatalenko/eslint-plugin-object-max-inline-spaces
```

```js
// eslint.config.js
import objectSpaces from 'eslint-plugin-object-max-inline-spaces';

export default [
  {
    plugins: { 'object-spaces': objectSpaces },
    rules: {
      'object-spaces/object-max-inline-spaces': ['error', { max: 4, consistent: true }]
    }
  }
];
```

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `max` | `4` | Max spaces in the one-line form (`{ a, b, c }` has 4). |
| `maxSimple` | `max` | Limit for simple objects, where every property is shorthand (`a`) or a spread of a plain name (`...a`). `Infinity` never splits them. |
| `consistent` | `true` | `true`: objects within `max` must be on one line. `false`: one line or fully multiline, never a mix. |
| `objectCurlySpacing` | `'always'` | Whether the one-line form has padding inside braces (`{ a }` vs `{a}`). Affects counting and the fixer. |
| `indent` | `2` | Indent unit (`number` or `'tab'`) the fixer uses when splitting. |

```js
// max: 4, maxSimple: 10
const { a, b, c, d, ...rest } = props;  // ok: simple, 6 spaces
return { a, b: 1, c };                  // error: `b: 1` is not simple, 5 spaces > 4
```

Applies to object literals and destructuring patterns. Autofixes in both directions; objects with comments between properties are reported but not fixed.
