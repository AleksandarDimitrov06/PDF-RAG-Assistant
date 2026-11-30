from langchain_classic.chains.history_aware_retriever import create_history_aware_retriever
from langchain_classic.chains.retrieval import create_retrieval_chain
from langchain_classic.chains.combine_documents import create_stuff_documents_chain
from langchain_core.prompts import ChatPromptTemplate,MessagesPlaceholder
from langchain_core.runnables.history import RunnableWithMessageHistory
from backend.memory import get_session_history


class RAGCore:
    def __init__(self,llms_service):
        self._llm = llms_service.llm
        self._question_rewrite_llm = llms_service.question_rewrite_llm

        self._question_prompt = ChatPromptTemplate.from_messages([
            ("system",
            "Given the chat history and the latest user question, "
            "rewrite the latest question so it can be understood without the chat history."
            "Do not answer the question, just rewrite it."
            ),
            MessagesPlaceholder("chat_history"),
            ("human", "{input}"),
        ])

        self._answer_prompt = ChatPromptTemplate.from_messages([
            ("system",
                "You are a helpful assistant. Answer the question using ONLY the "
                "context below. Be concise. If the answer is not in the context "
                "say: 'I don't have that information'."
                "\n\nContext:\n{context}"),
                MessagesPlaceholder("chat_history"),
            ("human", "{input}"),
        ])

        self._question_answer_chain = create_stuff_documents_chain(
            self._llm,
            self._answer_prompt,
        )


    
    def build_rag_chain(self, retriever):

        history_aware_retriever = create_history_aware_retriever(
            self._question_rewrite_llm,
            retriever,
            self._question_prompt
        )

        rag_chain = create_retrieval_chain(
            history_aware_retriever,
            self._question_answer_chain
        )

        return RunnableWithMessageHistory(
            rag_chain, 
            get_session_history, 
            input_messages_key="input", 
            history_messages_key="chat_history",
            output_messages_key="answer",
        )
        







