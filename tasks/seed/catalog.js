
import {createCategory} from "../../data/categories.js";
import {createLocation} from "../../data/locations.js";

// categories and locations. part b
export const seedCatalog = async () => {
  let terms = "Return the item on time and in the same condition.";

  // name, description, loan days, renewals, max per user, offer hours, terms
  let laptop = await createCategory("Laptop", "Laptops", 14, 2, 1, 48, terms);
  let desktop = await createCategory("Desktop", "Desktop computers", 30, 1, 1, 72, terms);
  let monitor = await createCategory("Monitor", "Monitors", 30, 2, 2, 48, terms);
  let projector = await createCategory("Projector", "Projectors", 3, 1, 1, 24, terms);
  let camera = await createCategory("Camera", "Cameras", 7, 1, 1, 24, terms);

  // name, building, room
  let library = await createLocation("Library Desk", "Library", "1st Floor");
  let helpDesk = await createLocation("IT Help Desk", "Babbio", "Room 104");
  let engLab = await createLocation("Engineering Lab", "Burchard", "Room 210");

  return {
    categories: {
      laptop: laptop,
      desktop: desktop,
      monitor: monitor,
      projector: projector,
      camera: camera
    },
    locations: {
      library: library,
      helpDesk: helpDesk,
      engLab: engLab
    },
    count: 8
  };
};
