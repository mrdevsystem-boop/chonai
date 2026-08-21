import { StubLeadRoutingProvider } from "./stub-lead-routing.provider";

describe("StubLeadRoutingProvider", () => {
  it("never makes a network call — logs internally only", async () => {
    const provider = new StubLeadRoutingProvider();
    const fetchSpy = jest.spyOn(global, "fetch" as never).mockImplementation(() => {
      throw new Error("must never be called");
    });

    await expect(
      provider.route({ leadId: "lead-1", fullName: "Nguyễn Văn A", companyName: "Acme Co", needs: "accounting" })
    ).resolves.toBeUndefined();

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
