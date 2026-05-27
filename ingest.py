"""
Run this once to build the vector database from data/ folder.
Re-run whenever you add or update docs.
Usage: python ingest.py
"""
import os
import shutil
from langchain_community.document_loaders import DirectoryLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings

DOCS_PATH = "./docs"
VECTOR_DB_PATH = "./vector_db"
EMBED_MODEL = "sentence-transformers/all-MiniLM-L6-v2"

print("Loading text documents...")
# Ensure it reads all the .txt files you just provided
loader = DirectoryLoader(DOCS_PATH, glob="**/*.txt", loader_cls=TextLoader)
documents = loader.load()
print(f"  Loaded {len(documents)} documents")

# Splitting by characters since these are flat text files
splitter = RecursiveCharacterTextSplitter(chunk_size=600, chunk_overlap=100)
chunks = splitter.split_documents(documents)
print(f"  Split into {len(chunks)} chunks")

print("Loading embedding model...")
embeddings = HuggingFaceEmbeddings(model_name=EMBED_MODEL)

if os.path.exists(VECTOR_DB_PATH):
    shutil.rmtree(VECTOR_DB_PATH)
    print("  Cleared old vector database")

print("Building vector database...")
Chroma.from_documents(documents=chunks, embedding=embeddings, persist_directory=VECTOR_DB_PATH)

print(f"\n{'='*40}")
print(f"  Done! {len(chunks)} chunks indexed.")
print(f"  Run: python app.py")
print(f"{'='*40}\n")