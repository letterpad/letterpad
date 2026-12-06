describe("Publishing", () => {
  const title = "Once upon a time in mexico " + +new Date();
  const slug = title.toLocaleLowerCase().replace(/ /g, "-");

  it("can publish new post", () => {
    // cy.getTestId("close-cookie-banner").click();
    cy.getTestId("createPostBtn").click();
    cy.getTestId("postStatus").should("have.text", "draft");
    cy.get('[aria-label="Post body"][contenteditable="true"]').should(
      "be.visible"
    );

    cy.setContent({ title, content: "Content written from cypress test." });

    cy.openSettings();
    cy.enterTags(["first-post"]);
    cy.wait(1000);
    cy.wait("@UpdatePostMutation");

    // cy.getTestId("slugInp").should("have.value", slug);

    cy.getTestId("publishBtn").click();
    cy.wait("@UpdatePostMutation");

    cy.getTestId("postStatus").should("have.text", "published");
    cy.getTestId("close-drawer").click();
    cy.reload();
    cy.get("#title-editor").should("contain.text", title);
    cy.get('[aria-label="Post body"][contenteditable="true"]').should(
      "contain.text",
      "Content written from cypress test."
    );
    cy.location("pathname").then((pathname) => {
      cy.request("POST", "/api/graphql", {
        query: `query ReopenedPost($id: String!) {
          post(filters: { id: $id }) {
            ... on Post { title html_draft stats { words } }
          }
        }`,
        variables: { id: pathname.split("/").filter(Boolean).pop() },
      }).then(({ body }) => {
        expect(body.errors).to.be.undefined;
        expect(body.data.post.title).to.equal(title);
        expect(body.data.post.html_draft).to.contain(
          "Content written from cypress test."
        );
        expect(body.data.post.stats.words).to.equal(5);
      });
    });
    cy.getTestId("back-button").click();
  });

  it.skip("can publish new post with same title and autogeneratd new tag", () => {
    cy.getTestId("createPostBtn").click();
    cy.setContent({
      title,
      content: "Content written from cypress test",
    });
    cy.openSettings();
    cy.getTestId("slugInp").should("have.value", slug + "-1");
  });

  it("publish post with no tags and then with tags", () => {
    cy.getTestId("createPostBtn").click();
    cy.setContent({
      title: "Another new post",
      content: "Content written from cypress test",
    });
    cy.openSettings();
    cy.getTestId("excerpt").type("This is an excerpt of the post");
    cy.getTestId("topicSelect").select("_topic_gaming", { force: true });

    cy.enterTags(["new-tag"]);
    cy.wait(1000);

    cy.enterTags(["first-post"]);
    cy.window().focus();

    cy.getTestId("publishBtn").click();
    cy.wait("@UpdatePostMutation");
  });

  it("can publish and unpublish", () => {
    cy.getTestId("createPostBtn").click();
    cy.setContent({
      title: "Another new post",
      content: "content",
    });
    cy.openSettings();
    cy.enterTags(["first-post"]);
    cy.getTestId("publishBtn").click();
    cy.getTestId("postStatus").should("have.text", "published");

    cy.getTestId("close-drawer").click();

    cy.setContent({
      content: "updated content",
    });
    cy.wait("@UpdatePostMutation");

    cy.openSettings();

    cy.getTestId("unPublishBtn").click();
    cy.wait("@UpdatePostMutation");
    cy.getTestId("postStatus").should("have.text", "draft");
  });
});

const asModule = {};
export default asModule;
