import { createApiApp } from './app';

const port = Number(process.env.PORT || 3001);

createApiApp().listen(port, '0.0.0.0', () => {
  console.log(`PawPath API listening on port ${port}`);
});
