import js from '@eslint/js';
import globals from 'globals';
export default [
  {ignores:['vendor/**','node_modules/**','work/**']},
  js.configs.recommended,
  {files:['js/**/*.js','sw.js'],languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:globals.browser},rules:{'no-empty':['error',{allowEmptyCatch:true}],'no-unused-vars':['error',{argsIgnorePattern:'^_',caughtErrorsIgnorePattern:'^_'}]}},
];
