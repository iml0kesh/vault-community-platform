import os
from langchain_community.document_loaders import DirectoryLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma

DOC_DIR = "./data"
DB_DIR = "./vector_db"

def build_vector_database():
    print("Loading text documents...")
    
    # Load ALL .txt files in the data directory
    loader = DirectoryLoader(DOC_DIR, glob="**/*.txt", loader_cls=TextLoader)
    documents = loader.load()
    print(f"Loaded {len(documents)} documents.")

    # Split the text into logical chunks
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=700, 
        chunk_overlap=100
    )
    chunks = text_splitter.split_documents(documents)
    print(f"Created {len(chunks)} chunks.")

    # Load the embedding model
    print("Loading embedding model...")
    embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")

    # Ingest into ChromaDB
    print("Ingesting chunks into ChromaDB...")
    vector_db = Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory=DB_DIR
    )
    
    print(f"Success! Vector database saved locally at: {DB_DIR}")

if __name__ == "__main__":
    if not os.path.exists(DOC_DIR):
        print(f"Please create the {DOC_DIR} folder and add your .txt files.")
    else:
        build_vector_database()