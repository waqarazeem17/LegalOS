import { requireUser } from "@/lib/rbac";
import { createClient } from "@/lib/actions";
import { Card, Field, PageHeader, SubmitButton, inputCls } from "@/components/ui";

export default async function NewClientPage() {
  await requireUser("client.write");

  return (
    <>
      <PageHeader title="New client" />
      <Card className="max-w-xl p-6">
        <form action={createClient} className="space-y-4">
          <Field label="Name *">
            <input name="name" required className={inputCls} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type *">
              <select name="type" required className={inputCls} defaultValue="INDIVIDUAL">
                <option value="INDIVIDUAL">Individual</option>
                <option value="COMPANY">Company</option>
              </select>
            </Field>
            <Field label="CNIC / Reg. no.">
              <input name="cnic" className={inputCls} placeholder="35202-1234567-1" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Phone">
              <input name="phone" className={inputCls} placeholder="+92300…" />
            </Field>
            <Field label="WhatsApp">
              <input name="whatsapp" className={inputCls} placeholder="+92300…" />
            </Field>
          </div>
          <Field label="Email">
            <input name="email" type="email" className={inputCls} />
          </Field>
          <Field label="Address">
            <textarea name="address" rows={2} className={inputCls} />
          </Field>
          <SubmitButton>Create client</SubmitButton>
        </form>
      </Card>
    </>
  );
}
