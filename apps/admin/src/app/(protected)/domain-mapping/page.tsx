import { redirect } from "next/navigation";

const DomainMapping = () => {
  redirect("/settings?selected=domain");
};

export default DomainMapping;
