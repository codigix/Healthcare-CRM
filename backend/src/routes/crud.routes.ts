import { Router } from 'express';
import { createCrudController } from '../controllers/crud.controller';
import { createCrud, type Resource } from '../services/crud.service';

/** The five usual endpoints of one table. */
export function crudRoutes(resource: Resource) {
  const controller = createCrudController(createCrud(resource));
  const router = Router();
  router.route('/').get(controller.list).post(controller.create);
  router.route('/:id').get(controller.get).put(controller.update).delete(controller.remove);
  if (resource.statusEndpoint) router.patch('/:id/status', controller.setStatus);
  return router;
}
