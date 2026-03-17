const { app, port } = require("./src/app");

app.listen(port, () => {
  console.log(`Confirmation-Based Transaction System running on http://localhost:${port}`);
});
