import { objectMaxInlineSpaces } from './rules/object-max-inline-spaces.js';

const plugin = {
	meta: { name: 'eslint-plugin-object-max-inline-spaces', version: '0.1.0' },
	rules: {
		'object-max-inline-spaces': objectMaxInlineSpaces
	}
};

export = plugin;
