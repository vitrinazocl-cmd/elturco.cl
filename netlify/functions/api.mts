import { handleApiRequest } from "../../lib/api-router";

export default async (req: Request) => {
  return handleApiRequest(req);
};
