// v4's PostCSS plugin moved to its own package, and vendor prefixing is now handled
// internally via Lightning CSS, so autoprefixer is no longer needed here.
module.exports = { plugins: { '@tailwindcss/postcss': {} } };
