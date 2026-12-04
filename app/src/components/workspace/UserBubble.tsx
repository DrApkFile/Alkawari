import { motion } from "motion/react";

export function UserBubble({ text }: { readonly text: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="flex justify-end my-4">
      <p data-testid="user-sentence" className="max-w-[85%] whitespace-pre-wrap wrap-anywhere rounded-[1.4rem] rounded-br-md bg-[rgba(30,50,90,0.85)] text-white px-4 py-2.5 text-[15px]">
        <span className="sr-only">You wrote: </span>{text}
      </p>
    </motion.div>
  );
}
