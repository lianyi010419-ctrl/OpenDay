import { playground, observePanels } from "./interaction.js";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
if (document.body.classList.contains("fusion")) {
  const projects = [...document.querySelectorAll("[data-slug]")].map(
    (card) => ({
      slug: card.dataset.slug,
      name: card.querySelector("strong").textContent,
      title: card.querySelector("b").textContent,
      summary: card.querySelector("p").textContent,
      tech: card.querySelector("code").textContent,
    }),
  );
  const buttons = document.querySelectorAll("[data-project]");
  const screen = document.querySelector(".screen");
  buttons.forEach((button, i) =>
    button.addEventListener("click", () => {
      const project = projects[i];
      buttons.forEach((el) => el.setAttribute("aria-pressed", el === button));
      document.querySelector(".project-description").textContent =
        project.summary;
      screen.querySelector("b").textContent = project.title;
      screen.querySelector(".line a").href = "/" + project.slug + "/";
      screen.querySelector(".caption a").href = "/projects/" + project.slug;
      screen.querySelector("code").textContent = project.tech;
      const image = screen.querySelector("img");
      image.src = "/" + project.slug + ".png";
      image.alt = project.name + " 应用界面";
      if (!reduce.matches)
        image.animate(
          [
            { opacity: 0.3, translate: "0 12px" },
            { opacity: 1, translate: "0 0" },
          ],
          { duration: 320 },
        );
    }),
  );
  playground(projects);
  observePanels(
    ".catalog,.screen,.grid a,#lab .picker,.sandbox,#notes details,#about",
  );
  if (location.hash === "#lab" || location.hash === "#notes")
    document.getElementById(location.hash.slice(1)).scrollIntoView();
} else {
  observePanels(".cards article,.reading h2,.reading .real,.post");
}
